# Logs

What a deployment logs, where each log is kept and for how long, and what watches it. The reference deployment is the one `infra/` builds: the frontend on AWS, the backend on Supabase. A deployment that changes a period or switches a log on records it in its own record of processing.

## Inventory

| Log                            | What a line holds                                                                                                                                                           | Personal data                                                 | Where it is kept                                       | Kept for                                            | Switched on by                        |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- | ------------------------------------- |
| Frontend server                | One JSON object per line: level, time, message, the project, attributes. Errors, refused bank sign-ins, `security-event` lines, `llm-call` lines (job, model, token counts) | None by design: no address, password, code or token is logged | CloudWatch log group `/openvaa/<environment>/frontend` | `log_retention_days`, 90 days by default            | Always                                |
| Edge Functions                 | One JSON object per line: one `call` line per served request, one `mail` line per mail, with the project                                                                    | None by design: never an address or a token                   | Supabase's function logs                               | The period of the project's Supabase plan           | Always                                |
| Sign-ins and other auth events | What Supabase Auth records: sign-ins, failures, password changes, with the user id and the network address                                                                  | User id, network address                                      | Supabase's auth logs                                   | The period of the project's Supabase plan           | Always                                |
| Database and API requests      | What Supabase records of each API request and of database errors                                                                                                            | Network address                                               | Supabase's API and database logs                       | The period of the project's Supabase plan           | Always                                |
| Admin audit log                | One row per change an administrator makes: actor, action, target, time                                                                                                      | The actor's and the subject's user ids                        | Table `public.admin_audit_log`                         | Until deleted; no period is set, see `RETENTION.md` | Always                                |
| AWS API calls                  | Who called which AWS API, from where                                                                                                                                        | The caller's identity and network address                     | The log bucket of `infra/modules/audit-logging`        | `retention_days`, 365 days by default               | Calling the module                    |
| Load balancer requests         | One line per request that reaches the origin: time, sender, path, status. The sender is CloudFront, so the viewer's address is not in the line                              | The path can name a project's content, never an answer        | The log bucket, under `requests/`                      | The bucket's `retention_days`                       | `log_bucket` of `frontend-service`    |
| Network flow                   | One record per accepted or refused connection                                                                                                                               | Network address                                               | The log bucket, under `network/`                       | The bucket's `retention_days`                       | `log_bucket` of `frontend-service`    |
| Web ACL metrics                | Counts per rule, no request content                                                                                                                                         | None                                                          | CloudWatch metrics                                     | 15 months, CloudWatch's own                         | `relay_rate_limit` or `managed_rules` |

## The daily copy of Supabase's logs

Supabase keeps its logs for the plan's period, a few days. The workflow `.github/workflows/copy-logs.yml` runs `infra/scripts/copy-supabase-logs.mjs` once a day: it reads the previous UTC day of the auth, API, database, storage and function logs through the Management API and stores them as hourly files under `supabase/<project ref>/<table>/<day>/` in the log bucket, where the bucket's `retention_days` applies. The files hold user ids and network addresses.

It runs only in a repository that sets the variables `LOG_COPY_ROLE_ARN`, `LOG_COPY_BUCKET`, `LOG_COPY_REGION` and `LOG_COPY_PROJECT_REF` and the secret `SUPABASE_ACCESS_TOKEN`. The role is the one `audit-logging` makes from its `log_copy` input; it can add objects under `supabase/` and do nothing else. A manual run of the workflow is a dry run by default.

## Security events

The server writes one warning line with the message `security-event` for each of these. The line names the event and the entry point (the Contestant App or the Admin App), and the log adds the project.

| `event`                   | When                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `sign-in-failed`          | A password sign-in the backend refused                                               |
| `sign-in-throttled`       | A password sign-in refused at the backend's rate limit                               |
| `sign-in-not-allowed`     | A correct password whose account holds no grant that opens the app it was tried in   |
| `code-sign-in-failed`     | A sign-in with an invitation code that was refused                                   |
| `second-factor-failed`    | A second-factor code the auth service refused, reported by the Admin App's page      |
| `second-factor-throttled` | A second-factor code refused at the auth service's rate limit, reported the same way |

## What watches the logs

| Watch            | What it does                                                                                                                   | Switched on by                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Failed rollout   | Mails the operator when a rollout of the service fails                                                                         | Always                                       |
| Refused sign-ins | Mails the operator when more `security-event` lines than the threshold arrive within five minutes                              | `security_event_alarm` of `frontend-service` |
| Trail digests    | CloudTrail writes a digest of every log file, so a changed or deleted file can be detected with `aws cloudtrail validate-logs` | Calling `audit-logging`                      |

## Not covered yet

- The copy of Supabase's logs is a day behind and has never run against a hosted project: its first run is the workflow's dry run, which shows whether the platform's log query answers as the script expects. A line Supabase drops before the daily run is not copied. A live log drain is a paid add-on of Supabase and is not set up.
- A second factor is checked between the browser and Supabase Auth. The Admin App's page reports a refused code to the server, which writes the `security-event` line; a caller who talks to the auth service directly leaves the refusal only in Supabase's auth log, which the daily copy keeps. A refused database request is in Supabase's logs alone.
- No alarm covers a change of grants, a sign-in from a new place or the throttle of the mailing functions.
- CloudFront writes no access log, so no log of the deployment's own holds a viewer's address per request. The load balancer's log covers every request that reaches the origin, not one CloudFront answers from its cache or refuses.
- The log bucket, its trail and the two alarms have passed Terraform's tests against mock providers. None has been applied to an AWS account.
