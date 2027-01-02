--------------------------------------------------------------------------------
-- The database's own scheduled jobs
--
-- Provides:
-- - the pg_cron extension, which runs them
-- - the job openvaa-delete-files-of-deleted-projects: private.delete_files_of_deleted_projects, which makes again the requests that failed when a project was deleted
-- - the job openvaa-remove-left-over-users: private.remove_left_over_users, which deletes the sign-in users still without access 30 days after their project was deleted
-- - the job openvaa-ask-for-limit-notices: private.ask_for_limit_notices, which has the admins of a project warned by mail before one of its limits is used up
-- - the job openvaa-ask-for-account-notices: private.ask_for_account_notices, which asks again for the mail that tells an account's owner of a changed password, address or second factor, and forgets the notices older than a day
-- - the job openvaa-purge-program-previews: private.purge_program_previews, so that a change a connected program previewed is erased when it can no longer be made
-- - the job openvaa-run-retention: private.run_retention, which deletes what is past its period, the personal fields of an old resolved support ticket included
--
-- All run as the owner, at times in UTC: the account notices are asked for every ten minutes, the previews are purged every hour, and the others once a day, the mails in the morning and the rest at night. `cron.job_run_details` holds the outcome of each run. No API role reaches the `cron` schema. Scheduling a name again replaces its job.
--
-- Depends on:
-- - 309-user-removals.sql (private.remove_left_over_users)
-- - 400-storage.sql (private.delete_files_of_deleted_projects)
-- - 530-limit-notices.sql (private.ask_for_limit_notices)
-- - 533-program-changes.sql (private.purge_program_previews)
-- - 536-account-notices.sql (private.ask_for_account_notices)
-- - 534-retention.sql (private.run_retention)
--------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron
WITH
  SCHEMA pg_catalog;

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

SELECT
  cron.schedule (
    'openvaa-ask-for-account-notices',
    '*/10 * * * *',
    'SELECT private.ask_for_account_notices()'
  );

SELECT
  cron.schedule (
    'openvaa-purge-program-previews',
    '47 * * * *',
    'SELECT private.purge_program_previews()'
  );

SELECT
  cron.schedule (
    'openvaa-run-retention',
    '17 3 * * *',
    'SELECT private.run_retention()'
  );
