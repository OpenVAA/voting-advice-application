--------------------------------------------------------------------------------
-- The account lookups of the sign-in, recovery and identity-provider requests, served by indexes
--
-- WHAT IT ADDS. private.identity_match_values, one row per account of auth.users whose app metadata holds an `identity_match_value`, with an index on that value, row-level security enabled with no policy and every API role's privileges revoked. private.sync_identity_match_value, a SECURITY DEFINER trigger function whose EXECUTE every API role is refused, and the trigger sync_identity_match_value on auth.users, after an insert and after an update of `raw_app_meta_data`, which keeps the table in step with the metadata. The table is filled once from the accounts that already hold a value.
--
-- WHAT IT CHANGES. Three lookups, with the same signatures, answers and privileges. private.email_holds_grant_in_project and private.caller_pending_email_taken compare a stored address as `lower(email)` under the nil instance id, the form the auth service's index on `(instance_id, lower(email))` serves. public.identity_account_find finds the match-value holder through private.identity_match_values and the placeholder account through that same auth index, each the oldest of its side, the match-value holder first.
--
-- WHAT IT LEAVES. Every other table, policy and function, and every index of the auth schema: the only object this adds to auth.users is the trigger.
--------------------------------------------------------------------------------

CREATE TABLE private.identity_match_values (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  match_value text NOT NULL
);

CREATE INDEX idx_identity_match_values_match_value ON private.identity_match_values (match_value);

ALTER TABLE private.identity_match_values ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.identity_match_values
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.sync_identity_match_value () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_match text := NEW.raw_app_meta_data ->> 'identity_match_value';
BEGIN
  IF v_match IS NULL THEN
    DELETE FROM private.identity_match_values m
    WHERE m.user_id = NEW.id;
  ELSE
    INSERT INTO private.identity_match_values AS m (user_id, match_value)
    VALUES (NEW.id, v_match)
    ON CONFLICT (user_id) DO UPDATE
    SET match_value = EXCLUDED.match_value
    WHERE m.match_value IS DISTINCT FROM EXCLUDED.match_value;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.sync_identity_match_value ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER sync_identity_match_value
AFTER INSERT OR UPDATE OF raw_app_meta_data ON auth.users FOR EACH ROW
EXECUTE FUNCTION private.sync_identity_match_value ();

INSERT INTO
  private.identity_match_values (user_id, match_value)
SELECT
  u.id,
  u.raw_app_meta_data ->> 'identity_match_value'
FROM
  auth.users u
WHERE
  u.raw_app_meta_data ->> 'identity_match_value' IS NOT NULL;

CREATE OR REPLACE FUNCTION private.email_holds_grant_in_project (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
      AND lower(u.email) = p_email
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.identity_account_find (p_match_value text, p_placeholder_email text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('id', u.id, 'email', u.email, 'raw_app_meta_data', u.raw_app_meta_data)
  FROM auth.users u
  WHERE u.id = COALESCE(
    (
      SELECT m.user_id
      FROM private.identity_match_values m
      WHERE p_match_value IS NOT NULL
        AND m.match_value = p_match_value
      ORDER BY (SELECT u1.created_at FROM auth.users u1 WHERE u1.id = m.user_id), m.user_id
      LIMIT 1
    ),
    (
      SELECT u2.id
      FROM auth.users u2
      WHERE p_placeholder_email IS NOT NULL
        AND u2.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
        AND lower(u2.email) = lower(p_placeholder_email)
      ORDER BY u2.created_at, u2.id
      LIMIT 1
    )
  );
$$;

CREATE OR REPLACE FUNCTION private.caller_pending_email_taken () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT EXISTS (
        SELECT 1
        FROM auth.users other
        WHERE other.id <> me.id
          AND other.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
          AND lower(other.email) = lower(btrim(me.email_change))
      )
      FROM auth.users me
      WHERE me.id = (SELECT auth.uid())
        AND NULLIF(btrim(me.email_change), '') IS NOT NULL
    ),
    false
  );
$$;
