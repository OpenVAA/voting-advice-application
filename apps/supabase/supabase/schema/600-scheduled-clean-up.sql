--------------------------------------------------------------------------------
-- The database's own daily jobs
--
-- Provides:
-- - the pg_cron extension, which runs them
-- - the job openvaa-purge-support-tickets: private.purge_support_tickets, so that the personal fields of an old resolved ticket are erased when no new ticket arrives
-- - the job openvaa-delete-files-of-deleted-projects: private.delete_files_of_deleted_projects, which makes again the requests that failed when a project was deleted
-- - the job openvaa-remove-left-over-accounts: private.remove_left_over_accounts, which deletes the sign-in accounts still without access 30 days after their project was deleted
--
-- All run at night, UTC, as the owner. `cron.job_run_details` holds the outcome of each run. No API role reaches the `cron` schema. Scheduling a name again replaces its job.
--
-- Depends on:
-- - 309-account-removals.sql (private.remove_left_over_accounts)
-- - 400-storage.sql (private.delete_files_of_deleted_projects)
-- - 513-support-ticket-rpcs.sql (private.purge_support_tickets)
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
    'openvaa-remove-left-over-accounts',
    '57 2 * * *',
    'SELECT private.remove_left_over_accounts()'
  );
