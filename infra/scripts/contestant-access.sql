-- Contestant App access: read, or set one key of one project's settings
--
-- Reads the Contestant App's access settings of the project named by PUBLIC_PROJECT_ID from its row of public.app_settings, or sets one of them. The keys a run sets, one per run:
--   contestantApp               true | false                          at access.contestantApp: the Contestant App is open, or closed to every contestant
--   contestantEditing           open | nominationsLocked | locked     at access.contestantEditing: what an entity's own editor may still change; `locked` also stops registration
--   underMaintenance            true | false                          at access.underMaintenance: the maintenance page every app shows while it is true
--   candidateRegistrationModes  a comma list of identity_provider, email and code, or nothing
--                                                                     at contestantApp.servedEntityTypes.candidate.registrationModes: how a candidate may register. Each mode is stored once, in the order identity_provider, email, code; the empty value stores an empty list, and the other served entity types are kept
--
-- A key or a value outside this list is refused before anything is written. A set builds whatever member is missing on the way to its key, because the settings row bootstrap.sql writes holds no `access` member and jsonb_set adds nothing under a member that is not there. It then reads the row back and fails when the stored value is not the one asked for or another member of the settings changed, and asks the database's own readers of the settings, private.contestant_editing_in, private.contestant_app_served_entity_types_valid and public.get_public_app_settings, whether they accept the new row. A value that is already the stored one is not written again, so `updated_at` stays as it was.
--
-- Run:
--   psql -X -f infra/scripts/contestant-access.sql
--
-- Run it by itself. Included from another script with `\i`, a failure ends this script only, and the status is the including script's.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct or session-pooler connection as `postgres`, the owner of public.app_settings.
--   2. No value is ever given with `-v` or in a connection URL argument. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used with the white space around it removed; one that is empty or holds only whitespace counts as not set.
--   Required:
--     PUBLIC_PROJECT_ID:      The project's id, a uuid. The project and its settings row must exist.
--   Optional:
--     CONTESTANT_ACCESS_SET:  `<key>=<value>`, one key from the list above. Not set, the run reads and writes nothing.
--
-- Exit status, which is psql's own:
--   0:  the values are printed, and a set is stored and read back
--   2:  the connection was refused or lost
--   3:  a finding, reported in an error whose message begins `contestant-access:`: PUBLIC_PROJECT_ID is not set or not a uuid, the project or its settings row does not exist, the row's `settings` is not a JSON object, CONTESTANT_ACCESS_SET is not `<key>=<value>` or names an unknown key or a value its key does not take, the value read back is not the one written, or a reader of the settings refuses the new row, which happens too when the row held a value they refuse before the run. Nothing has been written.
--
-- Output, one `name=value` line each: `contestant_app`, `contestant_editing`, `under_maintenance` and `candidate_registration_modes` (a comma list), each followed by `source=stored` for a stored value, `source=default` for the shipped default of a value the row does not hold, or `source=invalid` for a stored value the database or the screens do not read as one of its words; then `open_for_voters`, which decides who can read the stored settings. A set prints each of the four twice, with the prefixes `before_` and `after_`, then `open_for_voters` and `changed=yes` or `changed=no`. The project id is never printed.
\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- Each value is read into a psql variable of the script's own. `\unset` comes first, so a variable given from outside is never used. A variable the environment does not define becomes the empty value.
\unset project_id
\getenv project_id PUBLIC_PROJECT_ID
\if :{?project_id}
\else
  \set project_id ''
\endif

\unset access_set
\getenv access_set CONTESTANT_ACCESS_SET
\if :{?access_set}
\else
  \set access_set ''
\endif

-- Every value travels as a bound parameter, so none is in a statement's text.
SELECT
  btrim($1) = '' AS project_id_missing,
  lower(btrim($1)) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AS project_id_malformed,
  lower(btrim($1)) AS project_uuid
\bind :project_id \gset

\if :project_id_missing
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: PUBLIC_PROJECT_ID is not set, and nothing was written'; END $$;
\endif
\if :project_id_malformed
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: PUBLIC_PROJECT_ID is not a uuid, and nothing was written'; END $$;
\endif

-- The vocabulary: the path each key writes, and the JSON value each of its words stores. A key or a value outside it leaves the path or the value empty.
SELECT
  r.read_only,
  NOT r.read_only AND NOT r.pair AS set_not_pair,
  NOT r.read_only AND r.pair AND r.path IS NULL AS set_key_unknown,
  NOT r.read_only AND r.pair AND r.path IS NOT NULL AND r.value IS NULL AS set_value_refused,
  coalesce(r.path, '') AS set_path,
  coalesce(r.value, '') AS set_value
FROM (
  SELECT
    v.input = '' AS read_only,
    strpos(v.input, '=') > 0 AS pair,
    CASE v.key
      WHEN 'contestantApp' THEN '{access,contestantApp}'
      WHEN 'contestantEditing' THEN '{access,contestantEditing}'
      WHEN 'underMaintenance' THEN '{access,underMaintenance}'
      WHEN 'candidateRegistrationModes' THEN '{contestantApp,servedEntityTypes,candidate,registrationModes}'
    END AS path,
    CASE
      WHEN v.key IN ('contestantApp', 'underMaintenance') AND v.word IN ('true', 'false') THEN v.word
      WHEN v.key = 'contestantEditing' AND v.word IN ('open', 'nominationsLocked', 'locked') THEN to_jsonb(v.word)::text
      WHEN v.key = 'candidateRegistrationModes' AND NOT EXISTS (
        SELECT 1 FROM unnest(string_to_array(v.word, ',')) AS m (mode) WHERE btrim(m.mode) NOT IN ('', 'identity_provider', 'email', 'code')
      ) THEN (
        SELECT coalesce(jsonb_agg(c.mode ORDER BY c.position), '[]'::jsonb)::text
        FROM unnest(ARRAY['identity_provider', 'email', 'code']) WITH ORDINALITY AS c (mode, position)
        WHERE c.mode IN (SELECT btrim(m.mode) FROM unnest(string_to_array(v.word, ',')) AS m (mode))
      )
    END AS value
  FROM (
    SELECT i.input, btrim(split_part(i.input, '=', 1)) AS key, btrim(substr(i.input, strpos(i.input, '=') + 1)) AS word
    FROM (SELECT btrim($1) AS input) AS i
  ) AS v
) AS r
\bind :access_set \gset

\if :set_not_pair
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: CONTESTANT_ACCESS_SET is not of the form <key>=<value>, and nothing was written'; END $$;
\endif
\if :set_key_unknown
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: CONTESTANT_ACCESS_SET names a key other than contestantApp, contestantEditing, underMaintenance and candidateRegistrationModes, and nothing was written'; END $$;
\endif
\if :set_value_refused
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: CONTESTANT_ACCESS_SET gives a value its key does not take (contestantApp and underMaintenance take true or false, contestantEditing open, nominationsLocked or locked, candidateRegistrationModes a comma list of identity_provider, email and code), and nothing was written'; END $$;
\endif

-- One transaction. Each refusal below raises inside it, and psql then leaves without committing.
\if :read_only
  BEGIN READ ONLY;
\else
  BEGIN;
\endif

SELECT
  NOT EXISTS (SELECT 1 FROM public.projects WHERE id = $1::uuid) AS project_missing,
  NOT EXISTS (SELECT 1 FROM public.app_settings WHERE project_id = $1::uuid) AS row_missing,
  EXISTS (SELECT 1 FROM public.app_settings WHERE project_id = $1::uuid AND jsonb_typeof(settings) <> 'object') AS settings_not_object
\bind :project_uuid \gset

\if :project_missing
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: no project has the id PUBLIC_PROJECT_ID names, and nothing was written'; END $$;
\endif
\if :row_missing
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: the project has no settings row; infra/scripts/bootstrap.sql writes it. Nothing was written'; END $$;
\endif
\if :settings_not_object
  DO $$ BEGIN RAISE EXCEPTION 'contestant-access: the settings of the project are not a JSON object, and nothing was written'; END $$;
\endif

\if :read_only
  SELECT settings::text AS old_settings FROM public.app_settings WHERE project_id = $1::uuid \bind :project_uuid \gset
\else
  -- The row is locked until the commit, so the value read back is the one this run wrote.
  SELECT settings::text AS old_settings FROM public.app_settings WHERE project_id = $1::uuid FOR UPDATE \bind :project_uuid \gset

  -- Each member on the path is kept when it is an object and replaced by an empty one when it is not, and the key is set in the innermost. A value equal to the stored one is not written.
  WITH written AS (
    UPDATE public.app_settings AS s
    SET settings = jsonb_set(s.settings, a.p[1:1],
      CASE WHEN jsonb_typeof(s.settings #> a.p[1:1]) = 'object' THEN s.settings #> a.p[1:1] ELSE '{}'::jsonb END
        || jsonb_build_object(a.p[2], CASE WHEN cardinality(a.p) = 2 THEN a.v ELSE
          CASE WHEN jsonb_typeof(s.settings #> a.p[1:2]) = 'object' THEN s.settings #> a.p[1:2] ELSE '{}'::jsonb END
            || jsonb_build_object(a.p[3],
              CASE WHEN jsonb_typeof(s.settings #> a.p[1:3]) = 'object' THEN s.settings #> a.p[1:3] ELSE '{}'::jsonb END
                || jsonb_build_object(a.p[4], a.v))
        END))
    FROM (SELECT $2::text[] AS p, $3::jsonb AS v) AS a
    WHERE s.project_id = $1::uuid
      AND s.settings #> a.p IS DISTINCT FROM a.v
    RETURNING 1
  )
  SELECT count(*) > 0 AS changed FROM written
  \bind :project_uuid :set_path :set_value \gset

  SELECT settings::text AS new_settings FROM public.app_settings WHERE project_id = $1::uuid \bind :project_uuid \gset

  -- The read-back. The value at the path is the one asked for, and at every level of the path the members beside the next key are the ones the row held before.
  SELECT NOT coalesce(
    r.n #> r.p IS NOT DISTINCT FROM r.v
    AND NOT EXISTS (
      SELECT 1
      FROM generate_series(0, cardinality(r.p) - 1) AS i
      WHERE (CASE WHEN jsonb_typeof(r.n #> r.p[1:i]) = 'object' THEN r.n #> r.p[1:i] ELSE '{}'::jsonb END) - r.p[i + 1]
        IS DISTINCT FROM (CASE WHEN jsonb_typeof(r.o #> r.p[1:i]) = 'object' THEN r.o #> r.p[1:i] ELSE '{}'::jsonb END) - r.p[i + 1]
    ),
    false
  ) AS read_back_differs
  FROM (SELECT $1::jsonb AS o, $2::jsonb AS n, $3::text[] AS p, $4::jsonb AS v) AS r
  \bind :old_settings :new_settings :set_path :set_value \gset

  \if :read_back_differs
    DO $$ BEGIN RAISE EXCEPTION 'contestant-access: the row read back does not hold the value asked for, or another member of its settings changed, so nothing was written'; END $$;
  \endif

  -- The database's own readers of the settings: the editing word the policies read, the served entity types the registration rule reads, and the four values a visitor of a closed project is answered, none of which may read as "invalid".
  SELECT NOT coalesce(
    (r.p <> '{access,contestantEditing}'::text[] OR private.contestant_editing_in(r.n) IS NOT DISTINCT FROM (r.v #>> '{}'))
    AND private.contestant_app_served_entity_types_valid(r.n)
    AND NOT jsonb_path_exists(public.get_public_app_settings(r.project), '$.** ? (@ == "invalid")'),
    false
  ) AS readers_refuse
  FROM (SELECT $1::uuid AS project, $2::jsonb AS n, $3::text[] AS p, $4::jsonb AS v) AS r
  \bind :project_uuid :new_settings :set_path :set_value \gset

  \if :readers_refuse
    DO $$ BEGIN RAISE EXCEPTION 'contestant-access: the database reads the new settings as invalid, so nothing was written; read the row with CONTESTANT_ACCESS_SET not set, where a value it refuses shows source=invalid'; END $$;
  \endif
\endif

COMMIT;

-- The effective values: the stored one where the row holds it, the shipped default where it does not.
\if :read_only
  \set print_prefixed false
  SELECT $1 AS print_after \bind :old_settings \gset
\else
  \set print_prefixed true
  SELECT $1 AS print_after \bind :new_settings \gset
\endif

SELECT p.prefix || l.name || '=' || l.value || ' source=' || l.source
FROM (VALUES (0, ''), (1, 'before_'), (2, 'after_')) AS p (ord, prefix)
CROSS JOIN LATERAL (SELECT CASE WHEN p.ord = 2 THEN $2::jsonb ELSE $1::jsonb END AS s) AS r
CROSS JOIN LATERAL (
  VALUES
    (
      1,
      'contestant_app',
      coalesce((r.s #> '{access,contestantApp}')::text, 'true'),
      CASE
        WHEN r.s #> '{access,contestantApp}' IS NULL THEN 'default'
        WHEN jsonb_typeof(r.s #> '{access,contestantApp}') = 'boolean' THEN 'stored'
        ELSE 'invalid'
      END
    ),
    (
      2,
      'contestant_editing',
      coalesce(private.contestant_editing_in(r.s), (r.s #> '{access,contestantEditing}')::text, 'open'),
      CASE
        WHEN r.s #> '{access,contestantEditing}' IS NULL THEN 'default'
        WHEN private.contestant_editing_in(r.s) IS NOT NULL THEN 'stored'
        ELSE 'invalid'
      END
    ),
    (
      3,
      'under_maintenance',
      coalesce((r.s #> '{access,underMaintenance}')::text, 'false'),
      CASE
        WHEN r.s #> '{access,underMaintenance}' IS NULL THEN 'default'
        WHEN jsonb_typeof(r.s #> '{access,underMaintenance}') = 'boolean' THEN 'stored'
        ELSE 'invalid'
      END
    ),
    (
      4,
      'candidate_registration_modes',
      CASE
        WHEN coalesce(r.s #> '{contestantApp,servedEntityTypes}', 'null'::jsonb) = 'null'::jsonb THEN ''
        WHEN jsonb_typeof(r.s #> '{contestantApp,servedEntityTypes,candidate,registrationModes}') = 'array' THEN coalesce(
          (
            SELECT string_agg(m.mode #>> '{}', ',' ORDER BY m.position)
            FROM jsonb_array_elements(r.s #> '{contestantApp,servedEntityTypes,candidate,registrationModes}') WITH ORDINALITY AS m (mode, position)
          ),
          ''
        )
        WHEN r.s #> '{contestantApp,servedEntityTypes,candidate}' IS NULL THEN 'unserved'
        ELSE coalesce((r.s #> '{contestantApp,servedEntityTypes,candidate,registrationModes}')::text, 'unreadable')
      END,
      CASE
        WHEN coalesce(r.s #> '{contestantApp,servedEntityTypes}', 'null'::jsonb) = 'null'::jsonb THEN 'default'
        WHEN private.contestant_app_served_entity_types_valid(r.s) THEN 'stored'
        ELSE 'invalid'
      END
    )
) AS l (ord, name, value, source)
WHERE (p.ord <> 0) = $3::boolean
ORDER BY p.ord, l.ord
\bind :old_settings :print_after :print_prefixed \g

SELECT 'open_for_voters=' || open_for_voters::text FROM public.projects WHERE id = $1::uuid \bind :project_uuid \g

\if :read_only
\else
  SELECT 'changed=' || CASE WHEN $1::boolean THEN 'yes' ELSE 'no' END \bind :changed \g
\endif
