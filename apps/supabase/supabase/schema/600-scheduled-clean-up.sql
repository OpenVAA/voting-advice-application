--------------------------------------------------------------------------------
-- The database's own daily jobs
--
-- Provides:
-- - the pg_cron extension, which runs them
-- - the job openvaa-purge-support-tickets: private.purge_support_tickets, so that the personal fields of an old resolved ticket are erased when no new ticket arrives
-- - the job openvaa-delete-files-of-deleted-projects: private.delete_files_of_deleted_projects, which makes again the requests that failed when a project was deleted
-- - the job openvaa-remove-left-over-users: private.remove_left_over_users, which deletes the sign-in users still without access 30 days after their project was deleted
-- - the job openvaa-ask-for-limit-notices: private.ask_for_limit_notices, which has the admins of a project warned by mail before one of its limits is used up
--
-- The mails go out in the morning, the rest runs at night, UTC, as the owner. `cron.job_run_details` holds the outcome of each run. No API role reaches the `cron` schema. Scheduling a name again replaces its job.
--
-- Depends on:
-- - 309-user-removals.sql (private.remove_left_over_users)
-- - 400-storage.sql (private.delete_files_of_deleted_projects)
-- - 513-support-ticket-rpcs.sql (private.purge_support_tickets)
-- - 530-limit-notices.sql (private.ask_for_limit_notices)
--------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron
WITH
  SCHEMA pg_catalog;

SELECT
  cron.schedule (
    'openvaa-purge-support-tickets',
    '17 2 * * *',
    'SELECT private.purge_support_tickets()'
  );

SELECT
  cron.schedule (
    'openvaa-delete-files-of-deleted-projects',
    '37 2 * * *',
    'SELECT private.delete_files_of_deleted_projects()'
  );

SELECT
  cron.schedule (
    'openvaa-remove-left-over-users',
    '57 2 * * *',
    'SELECT private.remove_left_over_users()'
  );

SELECT
  cron.schedule (
    'openvaa-ask-for-limit-notices',
    '7 6 * * *',
    'SELECT private.ask_for_limit_notices()'
  );
