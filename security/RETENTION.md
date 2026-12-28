# Retention

How long the application keeps personal data, and what removes it. The clean-up is `private.retention_run` (`apps/supabase/supabase/schema/531-retention.sql`), run every day at 03:17 UTC by pg_cron; a database without pg_cron calls `public.run_retention` with the service role from outside.

A period marked "set by the deployment" is a column of `private.retention_settings`, a number of days. The software ships it unset, which keeps the data without limit, so that an update deletes nothing an operator has not decided. Set it with `infra/scripts/retention.sql`, as the database owner. The script stores the periods, reads them back and prints how many rows the next daily clean-up would remove; run without a value it only reads.

```bash
RETENTION_FEEDBACK_DAYS=365 \
  RETENTION_INVITATION_DAYS=180 \
  RETENTION_UNUSED_ACCOUNT_DAYS=90 \
  psql -X -f infra/scripts/retention.sql
```

The operator's deployments use 365, 180 and 90 days (decided 2026-12-28).

| Store                                 | Period                                                                                                                                                     | Removed by                                                                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Support tickets' personal fields      | 180 days after resolution, fixed                                                                                                                           | the daily clean-up, and each new ticket                                                                                                                                                              |
| Throttle rows (client address as key) | two days after the window began, fixed                                                                                                                     | the daily clean-up                                                                                                                                                                                   |
| Upload slots with no stored file      | one day after expiry, fixed                                                                                                                                | the daily clean-up                                                                                                                                                                                   |
| Feedback                              | `feedback_days` after it was stored, set by the deployment                                                                                                 | the daily clean-up                                                                                                                                                                                   |
| Invitations (address, code hash)      | `invitation_days` after the claim or the expiry, set by the deployment; an open invitation with no expiry is kept                                          | the daily clean-up; with their project or entity                                                                                                                                                     |
| Sign-in accounts with no access       | `unused_account_days` (at least 7) after the last sign-in, when the account holds no grant and no open invitation names its address, set by the deployment | the daily clean-up                                                                                                                                                                                   |
| A contestant's sign-in account        | until its holder deletes it                                                                                                                                | "Delete my account" in the Contestant App settings (`public.delete_own_account`), which also removes the grants, the stored birth date, the terms acceptances and the invitations naming the address |
| A contestant's profile and answers    | with the project, or until an administrator deletes the entity                                                                                             | the Admin App                                                                                                                                                                                        |
| Audit log, mailing records            | with the project                                                                                                                                           | deletion of the project                                                                                                                                                                              |
| Voters' answers                       | in the voter's browser only                                                                                                                                | the voter                                                                                                                                                                                            |

## Not covered yet

- No period for the audit log or the mailing records inside a living project.
- No end-of-election action that removes a project's accounts, invitations and identifiers in one step.
- Deleting an account leaves the profile and answers of the entity it edited: they are the project's data, and the administrator removes them on request.
- An administrator's account is not deleted by its holder; another administrator revokes its grants, after which it counts as an account with no access.
