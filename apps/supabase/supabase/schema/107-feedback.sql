-- Feedback table: anonymous voter feedback submissions
--
-- At least one of rating or description must be present (CHECK constraint).
-- The `enforce_feedback_shape` trigger caps the rating, the description, the url and the user agent of a new row and clamps its client date; stored rows are as they were written.
-- No UPDATE policy -- feedback is immutable after insert.
-- RLS policies are in 302-rls.sql.
-- Rate limiting trigger prevents spam (5 requests per 5 minutes per IP). It counts on `feedback:` keys of `private.access_throttle` (506-invitation-rpcs.sql) and keeps each address only until the next feedback after its window has ended.
-- The rate limit reads `private.deployment_settings` and keys a trusted `cf-connecting-ip` by `private.client_address_bucket`, both in 109-deployment-settings.sql.
--
-- `project_id` is nullable and its foreign key is ON DELETE SET NULL, so feedback outlives the project it is about. The two go together: SET NULL into a NOT NULL column would make the project delete fail.
--
-- The `enforce_feedback_project` trigger requires `project_id` at insert time and refuses an archived project. The API roles have no feedback UPDATE policy, so for them a NULL project arises only through ON DELETE SET NULL; the service role and the owner can still write one by UPDATE.
--
-- A null project_id makes the project-scoped predicates of `admin_select_feedback` and `admin_delete_feedback` (302-rls.sql) null, so each carries a second disjunct that admits a global-scope grant holder when `project_id IS NULL`. Only such a holder can read or delete an orphaned row.
--------------------------------------------------------------------------------
-- Private schema for the rate limit's helpers (not exposed via PostgREST)
--------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

--------------------------------------------------------------------------------
-- The client address the feedback rate limit is keyed on
--
-- With `p_trust_cf_connecting_ip` true, the key is the bucket `private.client_address_bucket` gives `cf-connecting-ip` when it parses as an address, otherwise the last `x-forwarded-for` entry when that parses, otherwise `unknown`. With it false, `cf-connecting-ip` is not read and the key is the last `x-forwarded-for` entry or `unknown`. An `x-forwarded-for` entry is normalised with `host()`. The flag has no default, so every caller decides.
--
-- `check_feedback_rate_limit` passes `private.deployment_settings.behind_cloudflare`. Behind Cloudflare, `cf-connecting-ip` is the connecting client and a client cannot choose it. Without Cloudflare in front, as on the local CLI stack or most self-hosted gateways, Kong forwards a client-sent `cf-connecting-ip` unchanged, so an untrusted deployment keys on the gateway-appended hop instead.
--
-- The gateway appends the last `x-forwarded-for` entry from the connection's peer; the earlier entries are written by the client and are never read, not even when the last entry is malformed. On hosted Supabase the last entry can be a platform-internal address shared by many voters, so a hosted deployment that leaves `behind_cloudflare` false collapses those voters into one bucket. That is why hosted deployments must set it.
--
-- Only the SECURITY DEFINER trigger `check_feedback_rate_limit` calls this function, so EXECUTE is revoked from PUBLIC here, and from the API roles after the blanket `private` grant in 301-auth-functions.sql.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.feedback_client_ip (p_headers json, p_trust_cf_connecting_ip boolean) RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  p_candidate text;
BEGIN
  IF p_headers IS NULL THEN
    RETURN 'unknown';
  END IF;

  IF p_trust_cf_connecting_ip THEN
    p_candidate := private.client_address_bucket(p_headers ->> 'cf-connecting-ip');
    IF p_candidate IS NOT NULL THEN
      RETURN p_candidate;
    END IF;
  END IF;

  p_candidate := NULLIF(btrim(split_part(p_headers ->> 'x-forwarded-for', ',', -1)), '');
  IF p_candidate IS NOT NULL THEN
    BEGIN
      RETURN host(p_candidate::inet);
    EXCEPTION
      WHEN invalid_text_representation THEN
        NULL;
    END;
  END IF;

  RETURN 'unknown';
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.feedback_client_ip (json, boolean)
FROM
  PUBLIC;

--------------------------------------------------------------------------------
-- Feedback table
--------------------------------------------------------------------------------
CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects (id) ON DELETE SET NULL,
  -- 1 to 5; enforce_feedback_shape refuses another value in a new row.
  rating integer,
  description text,
  -- When the voter sent the feedback, as the client reports it; `created_at` is when the row was stored.
  date timestamptz NOT NULL DEFAULT now(),
  -- The page the feedback was sent from.
  url text,
  -- The client's user-agent string.
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedback_rating_or_description CHECK (
    rating IS NOT NULL
    OR description IS NOT NULL
  )
);

--------------------------------------------------------------------------------
-- Rate limiting: 5 requests per 5-minute window per client IP
--
-- Each insert takes the key `feedback:<client address>` of `private.access_throttle` with `private.access_throttle_take`, then deletes the other `feedback:` keys whose window has ended with `private.access_throttle_sweep`, both in 506-invitation-rpcs.sql. An address therefore stays in the table until its window has ended and the next feedback from anyone arrives; on a quiet deployment the last senders' addresses stay until then.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_feedback_rate_limit () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  p_client_ip         text;
  p_behind_cloudflare boolean;
  v_key               text;
  v_admitted          boolean;
BEGIN
  -- A missing settings row reads as false, so cf-connecting-ip is then not trusted.
  p_behind_cloudflare := COALESCE((SELECT behind_cloudflare FROM private.deployment_settings), false);
  p_client_ip := private.feedback_client_ip(current_setting('request.headers', true)::json, p_behind_cloudflare);

  v_key := 'feedback:' || p_client_ip;
  v_admitted := private.access_throttle_take(v_key, 5, interval '5 minutes');
  PERFORM private.access_throttle_sweep('feedback:', v_key, interval '5 minutes');

  IF NOT v_admitted THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please try again later.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER check_feedback_rate_limit
BEFORE INSERT ON public.feedback FOR EACH ROW
EXECUTE FUNCTION public.check_feedback_rate_limit ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.check_feedback_rate_limit ()
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- A feedback row must name a project that is not archived when inserted
--
-- The INSERT policies are `WITH CHECK (true)`, so this trigger is what refuses a NULL `project_id` (23502) and a project whose lifecycle status is `archived` (OV105), for every caller. A suspended project still takes feedback. SECURITY DEFINER because `public.projects` has no anon policy; the function reads one status and returns no row data. It is INSERT-only because the foreign key's ON DELETE SET NULL is itself an UPDATE, which an UPDATE guard would refuse. A NULL project therefore still arises through ON DELETE SET NULL, and through an UPDATE by the service role or the owner; the API roles have no feedback UPDATE policy. A project that does not exist is left to the foreign key.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_feedback_project () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NEW.project_id IS NULL THEN
    RAISE EXCEPTION 'feedback.project_id must name a project'
      USING ERRCODE = 'not_null_violation',
            SCHEMA = 'public',
            TABLE = 'feedback',
            COLUMN = 'project_id';
  END IF;

  IF EXISTS (SELECT 1 FROM public.projects p WHERE p.id = NEW.project_id AND p.status = 'archived') THEN
    RAISE EXCEPTION 'The project is archived and takes no feedback'
      USING ERRCODE = 'OV105';
  END IF;

  RETURN NEW;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.enforce_feedback_project ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_feedback_project
BEFORE INSERT ON public.feedback FOR EACH ROW
EXECUTE FUNCTION public.enforce_feedback_project ();

--------------------------------------------------------------------------------
-- A new feedback row is bounded
--
-- Refuses a rating outside 1 to 5 (23514) and a description over 4,000 characters, a url over 256 characters (it holds the page's route id) and a user agent over 512 characters (22023); a client `date` more than a day from the time of the insert is stored as that time. INSERT-only, so the rows stored before it are as they were written; the columns carry no CHECK for the same reason. It runs as the inserting role: it reads nothing but the new row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_feedback_shape () RETURNS TRIGGER LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF NEW.rating IS NOT NULL AND NEW.rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'A feedback rating is from 1 to 5'
      USING ERRCODE = 'check_violation',
            SCHEMA = 'public',
            TABLE = 'feedback',
            COLUMN = 'rating';
  END IF;

  IF char_length(NEW.description) > 4000 THEN
    RAISE EXCEPTION 'A feedback description is at most 4000 characters' USING ERRCODE = '22023';
  END IF;

  IF char_length(NEW.url) > 256 THEN
    RAISE EXCEPTION 'A feedback url is at most 256 characters' USING ERRCODE = '22023';
  END IF;

  IF char_length(NEW.user_agent) > 512 THEN
    RAISE EXCEPTION 'A feedback user agent is at most 512 characters' USING ERRCODE = '22023';
  END IF;

  IF NEW.date NOT BETWEEN now() - interval '1 day' AND now() + interval '1 day' THEN
    NEW.date := now();
  END IF;

  RETURN NEW;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.enforce_feedback_shape ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_feedback_shape
BEFORE INSERT ON public.feedback FOR EACH ROW
EXECUTE FUNCTION public.enforce_feedback_shape ();
