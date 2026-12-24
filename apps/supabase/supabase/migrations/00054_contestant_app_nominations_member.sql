--------------------------------------------------------------------------------
-- Registration is allowed beside a stored `contestantApp.nominations`
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. private.contestant_app_served_entity_types_valid(jsonb) accepts `nominations` as a member of `contestantApp`, beside `questions` and `servedEntityTypes`, as the stored-settings schema of @openvaa/app-shared does. A project storing `contestantApp.nominations.hideElectionSymbol` keeps its served entity types: get_public_app_settings answers them as stored, and private.registration_mode_allowed_in allows the registration modes they list.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function, and the function's signature, volatility, search_path and grants.
--------------------------------------------------------------------------------


--------------------------------------------------------------------------------
-- contestant_app_served_entity_types_valid: is the stored `contestantApp.servedEntityTypes` one the Contestant App accepts?
--
-- `contestantApp.servedEntityTypes` declares both which entity types the Contestant App serves and which registration modes each allows: a type is served when it is a key of the object, and the key's value is `{"registrationModes": [...]}`. True when the member is absent or a JSON null, and when it is an object with at least one key, every key `candidate` or `organization`, every value an object whose only key is `registrationModes`, and every `registrationModes` a list of the strings `identity_provider`, `email` and `code`. False for every other value. False as well when `contestantApp` is an object holding a member other than `questions`, `nominations` and `servedEntityTypes`, such as a leftover `entityTypes`: the stored-settings schema of @openvaa/app-shared is strict at `contestantApp`, so the screens then drop the whole member, valid served entity types with it. What `questions` and `nominations` hold changes nothing, because the schema reads a refused `questions` or `nominations` as absent, and a `contestantApp` that is not an object stores no served entity types, so neither the screens nor the database allow any registration under it. It is that schema for `servedEntityTypes` and for the members beside it, so a value the screens refuse is one the database refuses too.
--
-- get_public_app_settings below answers "invalid" for the member when it is false, and private.registration_mode_allowed_in in 301-auth-functions.sql allows no registration at all.
--
-- It runs as its caller and reads no table. Both callers are definer functions, so no API role holds EXECUTE: the REVOKE here takes away the EXECUTE PostgreSQL gives PUBLIC on every new function, and 301-auth-functions.sql revokes what its grant on the `private` schema gives.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_app_served_entity_types_valid (p_settings jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  -- CASE is nested wherever a JSON function needs a value of one type, so it never sees another.
  SELECT CASE
    WHEN CASE WHEN jsonb_typeof(c.root) = 'object' THEN c.root - 'questions' - 'nominations' - 'servedEntityTypes' <> '{}'::jsonb ELSE false END THEN false
    WHEN c.served IS NULL OR jsonb_typeof(c.served) = 'null' THEN true
    WHEN jsonb_typeof(c.served) <> 'object' THEN false
    ELSE c.served <> '{}'::jsonb AND NOT EXISTS (
      SELECT 1 FROM jsonb_each(c.served) t
      WHERE t.key NOT IN ('candidate', 'organization')
        OR CASE
          WHEN jsonb_typeof(t.value) <> 'object' THEN true
          WHEN t.value - 'registrationModes' <> '{}'::jsonb THEN true
          WHEN jsonb_typeof(t.value -> 'registrationModes') IS DISTINCT FROM 'array' THEN true
          ELSE EXISTS (
            SELECT 1 FROM jsonb_array_elements(t.value -> 'registrationModes') m
            WHERE jsonb_typeof(m) <> 'string' OR (m #>> '{}') NOT IN ('identity_provider', 'email', 'code')
          )
        END
    )
  END
  FROM (SELECT p_settings -> 'contestantApp' AS root, p_settings #> '{contestantApp,servedEntityTypes}' AS served) c;
$$;
