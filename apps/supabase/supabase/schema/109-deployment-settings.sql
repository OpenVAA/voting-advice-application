-- Deployment settings: per-deployment values, and the client address rule the per-caller limits share
--
-- `private.deployment_settings` holds what a deployment configures that migrations cannot know. `private.client_address_bucket` is the one rule by which the per-caller limits bucket a trusted client address.
CREATE SCHEMA IF NOT EXISTS private;

--------------------------------------------------------------------------------
-- dns_labels_valid: is every entry of the list one lower-case DNS label?
--
-- True for an empty list. False when an entry is NULL or is not one label of at most 63 characters of `a` to `z`, digits and hyphens that neither starts nor ends with a hyphen, so an entry holding a dot or an upper-case letter fails. It is the CHECK of `deployment_settings.reserved_subdomains`, which cannot hold a sub-query itself.
--
-- It runs as its caller and reads no table. Only the owner writes the table it checks, so EXECUTE is revoked from PUBLIC here, and from the API roles after the blanket `private` grant in 301-auth-functions.sql.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.dns_labels_valid (p_labels text[]) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM unnest(p_labels) AS l (label)
    WHERE l.label IS NULL OR l.label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.dns_labels_valid (text[])
FROM
  PUBLIC;

--------------------------------------------------------------------------------
-- Per-deployment settings that migrations cannot know
--
-- A single row: the `singleton` key admits only `true`. `behind_cloudflare` states that every request reaches the API through Cloudflare, which sets `cf-connecting-ip` itself to the connecting client. The setting decides whether `cf-connecting-ip` is trusted as the address a per-caller limit is keyed on. `access_caller_max` is how many anonymous account-access operations one caller is admitted per project per ten minutes, 30 unless the bootstrap script sets another positive number.
--
-- `tenant_zone` is the host under which each project of a multi-project deployment gets a subdomain, or NULL when the deployment has none. `reserved_subdomains` are the labels under that zone no project may take: it must hold the label of every deployment host inside the tenant zone, the central host's first. `default_served_entity_types` is the `contestantApp.servedEntityTypes` a new project's settings start with. The rules of public.project_domains (306-project-domains.sql) read the first two, and project creation reads the third. `default_features` is the feature keywords a project with no list of its own has enabled.
--
-- The migration ships `behind_cloudflare` false. Hosted Supabase is behind Cloudflare, so a hosted deployment needs it true. A self-hosted gateway qualifies only when its origin accepts connections from Cloudflare alone; otherwise a client can send its own `cf-connecting-ip`. A deployment's value is written by the bootstrap script `infra/scripts/bootstrap.sql`, and the local stack's by seed.sql.
--
-- The five `retention_*_days` columns are how long the deployment keeps what the application stores without an end of its own, which private.run_retention (534-retention.sql) applies. Each is a number of days, and NULL keeps the store without limit, which is how every one ships: a deployment's operator decides each period and writes it by hand or with `infra/scripts/retention.sql`. `retention_feedback_days` counts from a feedback row's `created_at`. `retention_invitation_days` counts from an invitation's claim, or from its expiry when it was never claimed; an open invitation that does not expire is kept. `retention_unused_account_days` counts from the last sign-in (or the creation) of a sign-in account that is left over (private.user_is_left_over), and is at least 7, so an account in the middle of registering is not taken. `retention_audit_log_days` counts from an audit row's `created_at`. `retention_mailing_days` counts from the end of a mailing that was sent or stopped, and takes its recipient rows with it; a draft and a mailing still being sent are kept. Support tickets (180 days after resolution, 113-support-tickets.sql), throttle rows (two days after their window began) and expired upload slots (a day after expiry) have fixed periods and no column.
--
-- Only the owner reads or writes it: the owner's functions read it, seed.sql writes the local stack's row, and the bootstrap script writes a deployment's. RLS is enabled with no policy and every API role's privileges are revoked.
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.deployment_settings (
  -- The primary key, which only `true` passes, so the table holds at most one row.
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  -- True when every request reaches the API through Cloudflare.
  behind_cloudflare boolean NOT NULL DEFAULT false,
  -- The takes of `access_caller_take` one caller is admitted per project per ten minutes.
  access_caller_max integer NOT NULL DEFAULT 30 CHECK (access_caller_max > 0),
  -- The host under which a project's subdomain is one label, lower-case with no port and no trailing dot. NULL when the deployment has no tenant zone, and then no subdomain host is accepted.
  tenant_zone text CONSTRAINT deployment_settings_tenant_zone_check CHECK (
    length(tenant_zone) <= 253
    AND tenant_zone ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
  ),
  -- The labels under the tenant zone that no project may take, beside the fixed ones of 306-project-domains.sql. Each is one lower-case DNS label.
  reserved_subdomains text[] NOT NULL DEFAULT '{}' CONSTRAINT deployment_settings_reserved_subdomains_check CHECK (private.dns_labels_valid (reserved_subdomains)),
  -- The `contestantApp.servedEntityTypes` a new project's settings start with: the entity types the Contestant App serves and the registration modes each allows.
  default_served_entity_types jsonb NOT NULL DEFAULT '{"candidate": {"registrationModes": []}}' CONSTRAINT deployment_settings_default_served_entity_types_check CHECK (
    jsonb_typeof(default_served_entity_types) = 'object'
    AND private.contestant_app_served_entity_types_valid (
      jsonb_build_object(
        'contestantApp',
        jsonb_build_object('servedEntityTypes', default_served_entity_types)
      )
    )
  ),
  -- The feature keywords of a project whose own list is NULL.
  default_features text[] NOT NULL DEFAULT '{llm,connected_programs}' CONSTRAINT deployment_settings_default_features_check CHECK (private.feature_keywords_valid (default_features)),
  -- The SHA-256, in lower-case hex, of the secret with which the deployment's server proves that it sends a connected program's request. NULL refuses every program (private.admit_program_request).
  program_secret_hash text CONSTRAINT deployment_settings_program_secret_hash_check CHECK (program_secret_hash ~ '^[0-9a-f]{64}$'),
  -- The locales the deployment's application is built with, which every project's are drawn from (private.content_rule_locales). NULL when the deployment has not stored them, and then they are not checked.
  supported_locales text[] CONSTRAINT deployment_settings_supported_locales_check CHECK (
    private.project_locales_valid (supported_locales, supported_locales[1])
  ),
  -- The calls a connected program may make for one user in a minute.
  program_calls_per_minute integer NOT NULL DEFAULT 120 CONSTRAINT deployment_settings_program_calls_per_minute_check CHECK (program_calls_per_minute > 0),
  -- The largest change a connected program may preview, in bytes of its JSON.
  program_change_max_bytes integer NOT NULL DEFAULT 2000000 CONSTRAINT deployment_settings_program_change_max_bytes_check CHECK (program_change_max_bytes > 0),
  -- Whose administrative grants count only in a session that gave a second factor: `global`, the holders of a global grant, or `all`, everyone. An account with a verified factor is asked for it under either. Under `all`, which is also the value a deployment updated to this column gets, every administrator must enrol a factor before their next administrative request.
  admin_second_factor text NOT NULL DEFAULT 'all' CONSTRAINT deployment_settings_admin_second_factor_check CHECK (admin_second_factor IN ('global', 'all')),
  -- The days a feedback row is kept. NULL keeps it without limit.
  retention_feedback_days integer CONSTRAINT deployment_settings_retention_feedback_days_check CHECK (retention_feedback_days > 0),
  -- The days a claimed or expired invitation is kept. NULL keeps it without limit.
  retention_invitation_days integer CONSTRAINT deployment_settings_retention_invitation_days_check CHECK (retention_invitation_days > 0),
  -- The days a left-over sign-in account is kept after its last sign-in, at least 7. NULL keeps it without limit.
  retention_unused_account_days integer CONSTRAINT deployment_settings_retention_unused_account_days_check CHECK (retention_unused_account_days >= 7),
  -- The days a row of the admin audit log is kept. NULL keeps it without limit.
  retention_audit_log_days integer CONSTRAINT deployment_settings_retention_audit_log_days_check CHECK (retention_audit_log_days > 0),
  -- The days a sent or stopped mailing is kept. NULL keeps it without limit.
  retention_mailing_days integer CONSTRAINT deployment_settings_retention_mailing_days_check CHECK (retention_mailing_days > 0),
  -- The least a project may ask of its contestants at sign-in, as the app setting `access.contestantSecondFactor` names it: `off`, `optional` or `required`. A project whose own value is less strict is held to this one (private.contestant_second_factor).
  contestant_second_factor text NOT NULL DEFAULT 'off' CONSTRAINT deployment_settings_contestant_second_factor_check CHECK (
    contestant_second_factor IN ('off', 'optional', 'required')
  )
);

INSERT INTO
  private.deployment_settings
DEFAULT VALUES
ON CONFLICT DO NOTHING;

ALTER TABLE private.deployment_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.deployment_settings
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- The bucket of a client address: what counts as one client
--
-- Null for a NULL, blank or unparseable value. Otherwise the host of an IPv4 address, the IPv4 host of an IPv4-mapped IPv6 address (`::ffff:a.b.c.d`), and the /64 of any other IPv6 address, as `<network>/64`. A mask in the value never widens the bucket: an IPv4 address keeps its host and an IPv6 address its /64.
--
-- It is the one rule by which the per-caller limits bucket a trusted client address. It only parses; whether the address is trusted is each caller's to decide.
--
-- Only the owner's functions call it, so no API role holds EXECUTE: it is revoked from PUBLIC here, and from the API roles after the blanket `private` grant in 301-auth-functions.sql.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.client_address_bucket (p_address text) RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_inet inet;
BEGIN
  IF NULLIF(btrim(p_address), '') IS NULL THEN
    RETURN NULL;
  END IF;

  BEGIN
    v_inet := btrim(p_address)::inet;
  EXCEPTION
    WHEN invalid_text_representation THEN
      RETURN NULL;
  END;

  RETURN CASE
    WHEN family(v_inet) = 6 AND set_masklen(v_inet, 128) <<= '::ffff:0:0/96'::inet
      THEN host('0.0.0.0'::inet + (v_inet - '::ffff:0:0'::inet))
    WHEN family(v_inet) = 6 THEN network(set_masklen(v_inet, 64))::text
    ELSE host(v_inet)
  END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.client_address_bucket (text)
FROM
  PUBLIC;
