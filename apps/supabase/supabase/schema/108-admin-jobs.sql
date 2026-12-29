-- Admin jobs: the job store of the admin features
--
-- One row per run of an admin feature (QuestionInfoGeneration, ArgumentCondensation), from its start to its end. The Admin App inserts the row as `running` when the job starts; the frontend task running the job updates its progress and messages about once a second, which moves `heartbeat_at`; an admin's abort request sets `aborting`, which the task reads back on its next write; and the task's last write sets the end status. Every frontend task reads the same rows, so the job panels show the same jobs whichever task serves them.
--
-- A live row is one whose end_status is `running` or `aborting`. A project has at most one live row per feature (the unique index `idx_admin_jobs_one_live_job_per_feature` in 200-indexes.sql). A live row whose heartbeat is more than 30 seconds old belongs to a task that has stopped, and `fail_stale_admin_jobs` marks it `failed`. A finished row is not updated: the UPDATE policy reaches live rows only.
CREATE TABLE public.admin_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- The id the Admin App addresses the job by, generated when the job starts.
  job_id text NOT NULL,
  -- The admin feature that ran, an `AdminFeature` value: `ArgumentCondensation` or `QuestionInfoGeneration`.
  job_type text NOT NULL,
  -- The election the run was scoped to; set to null when the election is deleted.
  election_id uuid REFERENCES public.elections (id) ON DELETE SET NULL,
  -- The email address of the admin who ran the job, set by private.set_job_author (532-content-rules.sql).
  author text NOT NULL DEFAULT '',
  -- The job's state: `running` and `aborting` while it is live, then how it ended; `aborting` means an admin asked it to stop and `aborted` that it did.
  end_status text NOT NULL CHECK (
    end_status IN (
      'running',
      'aborting',
      'completed',
      'failed',
      'aborted'
    )
  ),
  start_time timestamptz,
  end_time timestamptz,
  -- The run's input parameters, recorded verbatim.
  input jsonb,
  -- The results the job accumulated, up to the point it ended.
  output jsonb,
  -- JSON array of the job's info, warning and error messages, written whole by the task running the job; the database does not read its entries.
  messages jsonb,
  -- The feature's own summary of the run, such as `{ questionsProcessed: n }`.
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The share of the job done, from 0 to 1.
  progress real NOT NULL DEFAULT 0 CHECK (
    progress >= 0
    AND progress <= 1
  ),
  -- When the task running the job last wrote the row; set by `admin_jobs_heartbeat`.
  heartbeat_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.admin_jobs FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

--------------------------------------------------------------------------------
-- The heartbeat
--
-- Every update that leaves a live row's end_status as it was comes from the task running the job, so it moves `heartbeat_at` to the database's own clock, unless the update sets `heartbeat_at` itself. An abort request changes the end_status and so does not count as a sign of life.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_jobs_heartbeat () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF NEW.heartbeat_at IS NOT DISTINCT FROM OLD.heartbeat_at
    AND NEW.end_status = OLD.end_status
    AND NEW.end_status IN ('running', 'aborting') THEN
    NEW.heartbeat_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER admin_jobs_heartbeat
BEFORE UPDATE ON public.admin_jobs FOR EACH ROW
EXECUTE FUNCTION public.admin_jobs_heartbeat ();

--------------------------------------------------------------------------------
-- fail_stale_admin_jobs: a live job whose task has stopped reads as failed
--
-- The task running a job writes its row about once a second. A live row of the project whose `heartbeat_at` is more than 30 seconds old is set to `failed`, with `end_time` at its last heartbeat. Returns the number of rows so set. The frontend's `JOB_STALE_AFTER_MS` (`apps/frontend/src/lib/server/admin/jobs/liveJob.ts`) holds the same window: a running job whose writes have failed for that long stops itself.
--
-- The Admin App calls it before it lists the project's jobs, and `admin_jobs_fail_stale_before_insert` calls it before a live row is inserted, so a stopped task's row neither shows as running nor holds its feature's slot in the one-live-job index.
--
-- SECURITY INVOKER: the update runs under the caller's row-level security, so it reaches only rows the caller may update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fail_stale_admin_jobs (p_project_id uuid) RETURNS integer LANGUAGE sql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
  WITH failed AS (
    UPDATE public.admin_jobs
    SET end_status = 'failed', end_time = heartbeat_at
    WHERE project_id = p_project_id
      AND end_status IN ('running', 'aborting')
      AND heartbeat_at < now() - interval '30 seconds'
    RETURNING 1
  )
  SELECT count(*)::integer FROM failed;
$$;

-- anon may update no admin_jobs row, so it has no use for the function; authenticated keeps the EXECUTE Supabase's default privileges give it.
REVOKE
EXECUTE ON FUNCTION public.fail_stale_admin_jobs (uuid)
FROM
  PUBLIC,
  anon;

CREATE OR REPLACE FUNCTION public.admin_jobs_fail_stale_before_insert () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  PERFORM public.fail_stale_admin_jobs(NEW.project_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER admin_jobs_fail_stale_before_insert
BEFORE INSERT ON public.admin_jobs FOR EACH ROW WHEN (NEW.end_status IN ('running', 'aborting'))
EXECUTE FUNCTION public.admin_jobs_fail_stale_before_insert ();
