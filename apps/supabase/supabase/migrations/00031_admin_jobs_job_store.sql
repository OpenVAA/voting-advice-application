--------------------------------------------------------------------------------
-- public.admin_jobs becomes the job store of the admin features
--
-- WHAT IT ADDS. Two columns of public.admin_jobs: progress (real, 0 to 1, default 0) and heartbeat_at (timestamptz, default now()). The unique index idx_admin_jobs_one_live_job_per_feature on (project_id, job_type) of the live rows, those whose end_status is 'running' or 'aborting', so a project runs at most one job of each feature at a time. The UPDATE policy admin_update_admin_jobs, under project.edit_questions like the table's other three policies, which reaches live rows only. The trigger admin_jobs_heartbeat, which sets heartbeat_at to now() on an update that leaves a live row's end_status and heartbeat_at as they were. The function public.fail_stale_admin_jobs (p_project_id), SECURITY INVOKER and not executable by anon, which sets end_status 'failed' and end_time to heartbeat_at on the project's live rows whose heartbeat_at is more than 30 seconds old and returns how many it set; and the trigger admin_jobs_fail_stale_before_insert, which calls it before a live row is inserted.
--
-- WHAT IT CHANGES. The CHECK constraint admin_jobs_end_status_check also admits 'running' and 'aborting'.
--
-- WHAT IT LEAVES. Every other column, the SELECT, INSERT and DELETE policies, the other indexes and the set_updated_at trigger. The rows already stored are finished jobs, and take the two new columns' defaults.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_jobs
DROP CONSTRAINT admin_jobs_end_status_check;

ALTER TABLE public.admin_jobs
ADD CONSTRAINT admin_jobs_end_status_check CHECK (
  end_status IN ('running', 'aborting', 'completed', 'failed', 'aborted')
);

ALTER TABLE public.admin_jobs
ADD COLUMN progress real NOT NULL DEFAULT 0 CHECK (
  progress >= 0
  AND progress <= 1
),
ADD COLUMN heartbeat_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_jobs_one_live_job_per_feature ON public.admin_jobs (project_id, job_type)
WHERE
  end_status IN ('running', 'aborting');

CREATE POLICY "admin_update_admin_jobs" ON public.admin_jobs
FOR UPDATE
  TO authenticated USING (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_questions')
    )
    AND end_status IN ('running', 'aborting')
  )
WITH
  CHECK (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_questions')
    )
  );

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
