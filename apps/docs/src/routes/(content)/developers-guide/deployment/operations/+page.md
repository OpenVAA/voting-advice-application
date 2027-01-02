# Operations

This page is for whoever runs a deployed OpenVAA instance after it is up. It covers scaling the frontend for election day, rolling back a release, tearing an environment down, restoring the database, rotating secrets, the email sending limits of Amazon SES and the job limit of the Admin App. Standing the instance up in the first place is described on the [Deployment](/developers-guide/deployment) page, and the settings of the hosted Supabase project on [Hosted Supabase settings](/developers-guide/deployment/hosted-settings).

Each section below says when the procedure is used, gives its command and the result to expect, and links to the step of the staging runbooks where it was carried out and measured. The runbooks hold the full procedure, with every check; this page is the summary. The values quoted are staging's, each with the date it was read.

The operator of a Contestant App launch follows [Contestant App launch](/developers-guide/deployment/contestant-app-launch): opening, locking, re-opening and closing the app, its incidents and its pre-launch checks.

## Election-day scaling

**When:** ahead of a peak whose time is known, such as an election day. Target tracking adds tasks only once it sees the load, so for a known peak the floor is raised beforehand by a scheduled action, and the tasks are running when the voters arrive.

1. Write two entries in the AWS root's `terraform.tfvars`: one that raises the floor before the peak, with a ceiling no lower than the floor, and one that lowers it back to `task_floor` and `task_ceiling` afterwards. The schedules are read in UTC, so convert the peak's local times first. The numbers are an example:

   ```hcl
   scheduled_floor_changes = [
     {
       name         = "election-day-raise"
       schedule     = "at(2027-04-11T05:00:00)"
       min_capacity = 4
       max_capacity = 6
     },
     {
       name         = "election-day-lower"
       schedule     = "at(2027-04-11T20:00:00)"
       min_capacity = 1
       max_capacity = 2
     },
   ]
   ```

2. Well before the raise, plan with the digest the service runs, so that the plan shows the two scheduled actions alone, and apply that plan once. Commit the change of `terraform.tfvars`.

   ```bash
   T=infra/envs/staging/aws   # your AWS root
   DIGEST=$(infra/scripts/running-image-digest.sh \
     --cluster openvaa-staging --service openvaa-staging-frontend \
     | sed -n 's/^running_image_digest=//p')
   terraform -chdir="$T" plan -input=false \
     -var "image_digest=$DIGEST" -out=tfplan
   terraform -chdir="$T" apply -input=false tfplan
   ```

   Expected: the plan reads `Plan: 2 to add, 0 to change, 0 to destroy.` and creates the two scheduled actions and nothing else. Any other plan is not applied.

3. Make no apply and no deploy between the two actions. Inside that window the scalable target's bounds are the raising entry's, a plan shows them as a change, and an apply, including the one a push to `deploy/staging` makes, would put back `task_floor` and `task_ceiling` in the middle of the peak.
4. After the lowering has run and the task count is back at the floor, remove both entries, plan again with the running digest, apply once and commit. Expected: `Plan: 0 to add, 0 to change, 2 to destroy.`, the two scheduled actions alone.

On staging, on 2026-11-13, a pair that raised the floor from 1 to 2 and lowered it ten minutes later was planned as `Plan: 2 to add, 0 to change, 0 to destroy.` and applied. Each action ran within a minute of its time, the service ran 2 tasks at the first minute read after the raise, and target tracking brought it back to 1 task within a minute of the lowering, at idle CPU. The removal's plan read `Plan: 0 to add, 0 to change, 2 to destroy.`. See [Step 12 of the AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-12-the-floor-raised-ahead-of-time-and-lowered-again) and its [§ Election day](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#election-day).

### Capacity

On staging, on 2026-11-19, the load check replayed one recorded voter journey in five-minute steps of 2, 5, 10, 20 and 40 journeys a minute against build `a7003b490`, and every step met its thresholds. Staging served at least 40 voter journeys a minute with `trackEvents` false: at that step one task served them, at 44.86 % CPU at most and 20.46 % memory, and the service did not scale out. This is **a lower bound, not a maximum**: 40 journeys a minute was the highest step run, the step cap set from the hosted Supabase project's plan, and no resource limited it. It also holds only under the condition it was measured in: `trackEvents` was false on staging, so the journey sent pageviews only. A deployment with `trackEvents` true sends more events through the analytics relay for each voter, which the figure does not cover. Size the election-day floor from the expected peak with that in mind. See the [capacity row of the AWS runbook's Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#observations).

## Rollback

**When:** a release that does not start or does not pass its checks.

A release whose tasks fail to start is rolled back by the ECS deployment circuit breaker without anyone acting: the service counts the tasks that fail to start, returns to its last completed deployment and keeps the old task serving meanwhile. The rollback publishes `SERVICE_DEPLOYMENT_FAILED`, which the stack's alert rule mails to the alert address. On staging, on 2026-11-13, a revision with `ORIGIN` left out was applied: three of its tasks failed, the circuit breaker rolled the service back to the previous revision, which was steady 72 seconds later, and a request loop through the public name counted 692 requests over the fault with no answer that was not 2xx. The alert mail arrived. See [Step 10 of the AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-10-a-rollout-that-fails-its-rollback-and-its-alert).

After such a rollback the service runs the old revision while the Terraform state names the failed one. The fix goes forward: commit it and push the commit to `deploy/staging`, which starts the deploy workflow's gated job.

```bash
git push origin <fixed commit>:refs/heads/deploy/staging
```

Expected: the run asks the `staging` environment's reviewer twice. Once the first review is approved the plan job builds, plans and prints the plan in the run's summary. Once the second is approved, given with that plan on screen, the deploy job plans again and refuses a plan that differs from the one shown, then runs the migrations and the functions, applies, waits for the rollout to read `COMPLETED`, runs the smoke specs and reads `/api/health` serving the pushed commit. A red run keeps what it already did, pushed migrations included, so a later fix is again a new commit on `deploy/staging`. See [§ The gated job and its order](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#the-gated-job-and-its-order) and [§ Recovery](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#recovery) of the infrastructure README, and [Step 11](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-11-the-restore-and-the-stop-signal) for the apply that brought staging's state and service back together.

A release that starts but fails the smoke run is not rolled back automatically: the stack keeps serving it until a fixed commit is deployed. Rolling back to the previous task definition when the smoke run fails is future work (FUT-10).

A release that starts but misbehaves can be returned to an earlier image by a hand plan and apply of that image's digest, as [Contestant App launch § Incident: rolling back](/developers-guide/deployment/contestant-app-launch#incident-rolling-back) describes. On staging, on 2026-12-11, a hand plan and apply of the previous image's digest replaced the task definition and updated the service and nothing else; 182 seconds after the apply began the service was stable and `/api/health` served the previous build, and a request loop through the public name counted 189 requests over the change with no answer that was not 2xx. The apply of the recorded digest put the running build back, after which a plan with it showed no changes.

## Client errors

**What:** an error thrown in the browser, an unhandled promise rejection, an unexpected error while loading or rendering a page (status 500 or above), and an error the app caught and handled, such as a video that failed to play or a refused video value, in the Voter, Contestant and Admin Apps.

The browser reduces each error to a short record and posts it to the app's own `/api/client-error` endpoint. The server checks the record again and writes it as one JSON line on the container's stderr, so it lands in the service's CloudWatch log group with `msg` `Client error` and level `ERROR`. The feature has no setting: it runs on every deployment.

| Field                    | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attributes.kind`        | `error` (thrown), `rejection` (unhandled rejection) or `navigation` (an error while loading or rendering a page). `error` and `rejection` also cover errors the app caught itself                                                                                                                                                                                                                                                                                   |
| `attributes.app`         | `voter`, `contestant` or `admin`, or `null` when the page is not a page of the apps                                                                                                                                                                                                                                                                                                                                                                                 |
| `attributes.routeId`     | The page's route id, such as `/(voters)/elections`, or `null`. A route id names its parameters and holds none of their values                                                                                                                                                                                                                                                                                                                                       |
| `attributes.status`      | The error page's status, for `navigation` only                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `attributes.build`       | The server's build id                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `attributes.clientBuild` | The build id the browser was running                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `attributes.project`     | The project the server served the report's request for                                                                                                                                                                                                                                                                                                                                                                                                              |
| `err.type`               | The error's class name, such as `TypeError`; `NonError` for a rejection whose reason is not an error. A video whose media failed is `MediaErrAborted`, `MediaErrNetwork`, `MediaErrDecode`, `MediaErrSrcNotSupported`, `MediaErrNoSource` (every source failed) or `MediaErrUnknown`; a caption file is `CaptionHttpError`, `CaptionTooLargeError`, `CaptionNetworkError`, `CaptionTruncatedError` (cut at a parse limit) or `CaptionFileEmpty` (no captions in it) |
| `err.message`            | Kept only for the error types the JavaScript engine composes (`TypeError`, `ReferenceError`, `RangeError`, `SyntaxError`, `URIError`, `EvalError`): the first line, with URLs, quoted text, email addresses, tokens, UUIDs and runs of four or more digits replaced by placeholders, cut to 300 characters. Empty for every other type                                                                                                                              |
| `err.stack`              | At most five frames of the app's own scripts, each `function path:line:column`, with no host, query or fragment                                                                                                                                                                                                                                                                                                                                                     |

Never recorded: the page's URL, query or fragment, route parameters, the locale, cookies, the client's address, the user agent, and any message an application error carries. The browser sends the report without cookies, and the endpoint reads no header but the four it needs to judge the request (`Sec-Fetch-Site`, `Origin`, `Content-Type`, `Content-Length`) and `Sec-GPC`, which only decides the PostHog forward below.

Limits:

- The browser sends at most 10 reports per page load and the same error once, in a body of at most 2048 bytes.
- What the window raises in the second after `beforeunload` is not reported: leaving a page cancels its pending loads, which is no error of the app.
- The server reads at most 4096 bytes of a body, and refuses a request from another origin (403), one that is not JSON (415), one that is too large (413) or one outside the record's vocabulary (400).
- Each task admits a burst of 60 reports and then 1 a second. A report over that is answered 429 and only counted; the count is written before the next accepted report as one line with `msg` `Client error reports dropped` and `attributes.dropped`. The limit is shared by every project the task serves, so the count line names no project. With N tasks the service admits N times that rate.
- No per-address limit is applied at the edge: the optional WAF rate rule covers `/api/usage` only.

### Consent

No consent is asked for this record, and it does not follow the analytics consent or `Sec-GPC`; the PostHog forward below does:

1. The record holds no personal data: no identifier, no address, no user agent, no cookie and no text the application composes; a route id carries no values.
2. The endpoint reads no client address or user agent, and the browser sends no cookie, so nothing in the record can be joined to a visitor.
3. It is the service's own fault reporting, needed to keep the service the visitor asked for working.
4. The connection carries the visitor's address, as every page request does; the application does not log it.

Residual risk: an engine error message can still hold unquoted text that a visitor typed, when code passes that text to an engine function that echoes it. Firefox's `URL` constructor does this: its message reads `URL constructor: <input> is not a valid URL.`, so a name passed to `new URL()` could survive the redaction.

### PostHog

On a deployment with `ANALYTICS_PROVIDER=posthog`, an accepted report can also be sent to PostHog as an `$exception` event, through the analytics relay's queue and PostHog provider, with nothing else to configure. It is sent only under the same policy as every other usage event: the browser marks each report with whether the visitor's events may be sent on the page, which requires `analytics.trackEvents` and, in the `gated` consent mode, a granted consent (on Contestant App pages, the contestant's own choice), and the server forwards only a report so marked whose request carries no `Sec-GPC`. Nor is it sent for a record without a route id, nor for a report made while an administrator acts as an entity. The server writes its log line either way. The event carries the record's fields and nothing that identifies the visitor: no visit id, a fresh random id per event, no person profile and no location. With any other provider nothing goes to PostHog. The server log stays the complete record. Forwarding the log group to PostHog through a CloudWatch Logs subscription is the other route, and it is not built.

### Reading them

In CloudWatch Logs Insights, on the service's log group:

```
fields @timestamp, attributes.app, attributes.routeId, err.type, err.message, attributes.build
| filter msg = "Client error"
| sort @timestamp desc
```

A record whose `attributes.clientBuild` differs from `attributes.build` comes from a browser tab still running the previous deployment.

## Per-project figures

**What:** how much each project of a deployment is used and mailed. The database counts the mails; the logs of the Edge Functions and of the frontend server carry the project on every line; and the analytics relay's events are a further source.

**The mails, in the database.** The Edge Functions count every mail they hand to the mail server in `private.mail_counts`, by project, day (UTC) and kind, sent or failed, a second attempt at a mail counted again. A row holds no address. The counts are kept for as long as the project exists, so they cover any period, where a log is kept for days or months. No API role can read the table; an operator asks it as `postgres`, in the SQL editor or with `psql`. The mails of each project in one month:

```sql
select
  coalesce(
    p.name,
    'no project (the deployment''s own mails)'
  ) as project,
  sum(c.sent) as sent,
  sum(c.failed) as failed
from
  private.mail_counts c
  left join public.projects p on p.id = c.project_id
where
  c.day >= date '2027-03-01'
  and c.day < date '2027-04-01'
group by
  c.project_id,
  p.name
order by
  sent desc
```

Grouping also by `c.mail` splits them by [kind of mail](/developers-guide/backend/edge-functions#logs).

**The Edge Functions' lines.** `account-access`, `user-notice`, `contestant-admin`, `limit-notify`, `support-notify` and `mass-mail` write one JSON line per served call, with `event` `call`, and one per mail sent or failed, with `event` `mail`; each carries the served project as `project`, and none carries an address or a token ([Edge Functions § Logs](/developers-guide/backend/edge-functions#logs)). Supabase keeps them in the project's function logs, which the Logs Explorer of the Supabase dashboard queries, and a log drain can forward them to a store of your own. This query counts the mails each project sent per day:

```sql
select
  toDate (timestamp) as day,
  JSONExtractString (
    substring(event_message, position(event_message, '{')),
    'project'
  ) as project,
  count() as mails
from
  logs
where
  source = 'function_logs'
  and event_message like '%"event":"mail"%'
  and event_message like '%"outcome":"sent"%'
group by
  day,
  project
order by
  day desc,
  mails desc
limit
  1000
```

The query is written from [Supabase's guide to querying logs with SQL](https://supabase.com/docs/guides/telemetry/advanced-log-filtering), read on 2026-12-23, which describes ClickHouse SQL over one `logs` table. It has not been run on a hosted project yet. It counts within the time range chosen in the Logs Explorer.

The same shape with `"event":"call"` counts calls, and grouping also by the same `JSONExtractString` call with `'fn'` or `'mail'` in place of `'project'` splits them by function or by kind of mail. The line is read from its first `{`, because a function server may write a timestamp and a level before it.

**The frontend server's lines.** Every line the server writes while it serves a request that has a project is one JSON line with the project in `attributes.project`, the client error lines of [Client errors](#client-errors) included. The exception is the line that counts dropped client error reports, which covers every project the task serves and names none. In CloudWatch Logs Insights, on the service's log group, this query counts each project's lines per day:

```
fields @timestamp, attributes.project
| filter ispresent(attributes.project)
| stats count(*) as lines by attributes.project, bin(1d)
```

Adding `| filter msg = "Client error"` before `stats` counts each project's client errors instead.

These are the server's lines only. What a browser writes to its own console is not a server line and is not in the log group; a browser's error reaches it only as a client error report.

**The analytics relay's events.** Each usage event the relay forwards carries the project the server served as `openvaa.project` ([Analytics](/developers-guide/configuration/analytics)), so a provider's own reports split by that property. The logs above need no analytics provider and cover what the events do not, mail among it; the events cover what visitors do, which the logs do not.

**Use, with the `log` provider.** With `ANALYTICS_PROVIDER` set to `log`, those events are in the logs too: the server writes each one as one line to the service's log group, the event's name in `msg` and the project in `attributes.openvaa.project`. This query counts the pages each project showed per day:

```
fields @timestamp, attributes.openvaa.project as project
| filter msg = "pageview" and ispresent(project)
| stats count(*) as pageviews by project, bin(1d)
```

**Lines with no project.** Two requests are served as the deployment. In host mode an Admin App password recovery asked on the [central host](/developers-guide/configuration/environmental-variables#project-resolution) names no project ([Deployment § Serving several projects](/developers-guide/deployment#serving-several-projects-host-mode)), and in both modes the mail that tells a person of an invitation to administer an account or a project (`mail-admin-invitation`) names none. Their `call` lines and their `mail` lines, `"mail":"adminAppRecovery"` or, for an invited administrator, `"mail":"adminAppSignIn"` for the recovery and `"mail":"adminAppInvitation"` for the invitation, carry `"scope":"deployment"` and no `project`, so the query above, which groups by `project`, counts them in a group whose project is empty. To count them alone, filter on `event_message like '%"scope":"deployment"%'`. A line of such a request that reports a failure carries the same scope.

## Several hosts

**What:** checking each host of a deployment that serves several projects under a `tenant_zone`, after a deploy or before an election day. The deployed smoke run, the conformance probe and the voter load check each take a list of hosts; with none, each behaves as for one host.

**The deployed smoke run.** `SMOKE_HOSTS` lists bare lower-case hosts, separated by commas. Each must be the host of the deployment's `public_origin` or one label under its committed `tenant_zone`; an entry without a `tenant_zone` can list only the `public_origin` host. Any other host is refused by name, `SMOKE TARGET REFUSED: SMOKE_HOSTS names <host>, …`, before any request. After the base gate's lines, the gate prints three lines per host, `host=<host> <check> PASS` or `host=<host> <check> FAIL: observed …, expected …`, and runs no spec when any fails:

| Host                                                                                        | Checks                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a [tenant host](/developers-guide/configuration/environmental-variables#project-resolution) | `origin`, `sha` and `project-id`: its `data-project-id` equals what `project_for_host(<host>)` answers, asked anonymously of the Supabase project the deployment's tfvars name |
| the central host                                                                            | `origin`, `sha` and `voter-404`: `/` answers 404, because the central host serves no voter route                                                                               |
| the host of `public_origin`                                                                 | `origin`, `sha` and `project-id`: its `data-project-id` equals the tfvars' `public_project_id`                                                                                 |

The voter and contestant specs still run against the base URL alone. In the pipeline, the deployment's entry in `infra/bootstrap/deployments.auto.tfvars.json` lists the hosts as `smoke_hosts`, an array, and `deploy.yml` passes them as `SMOKE_HOSTS` to the smoke run when the entry sets `smoke`. Its re-read of `/api/health` after the smoke run, which runs whether or not `smoke` is set, reads every listed host after the domain and prints `served_build_after_smoke_host=<host> <build>` for each, failing on any host that does not serve the deployed commit. Adding `smoke_hosts` to an entry needs no apply of the bootstrap root, which does not use the field; see [`infra/README.md` § Adding a deployment](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#adding-a-deployment).

**The conformance probe.** `node infra/scripts/probe-hosted.mjs --root <root> --host <host>`, with `--host` repeated for each host, asks `project_for_host` about each with the publishable key. `hosts.project` prints `PASS hosts.project <host>` when the host serves a project, `FAIL hosts.project <host>: answers no project` when it serves none and `FAIL hosts.project <host>: not read (<reason>)` when the lookup failed; no line names the project's id. For each host that serves a project, `rows.read-whole` prints one more line, `PASS rows.read-whole <host>` or its `FAIL`, after its own, judging that project's nominations by the same rule as the root project's: all of them read at once, and more than 1000. **A tenant project with 1000 nominations or fewer therefore fails its `rows.read-whole` line**, though nothing is wrong with its host; that threshold proves a read past the hosted default page, and a small project cannot show it. Read that line only for a project large enough. `--check hosts.project` runs the host lookups alone, from the public API alone, and needs only `SUPABASE_PUBLISHABLE_KEY`. The deploy pipeline's probe passes no `--host`.

**The voter load check.** `infra/scripts/load-check.sh` runs several recorded journeys at once, one per tenant host, as one multi-project scenario: `--journey <file>[@<weight>]`, `--base-url` and `--confirm-target` are each repeated, every https base URL needs its own confirmation, and all journeys must use the deployment's one Supabase host. A journey embeds its project's id, so record one per tenant host. Each step's rate is shared among the journeys by weight. After the usual step and figure lines it prints one line per host and step, `host=<host> step=<i> rate_per_min=<r> page_p95_ms=<x> error_rate=<e>`, which shows one project slowing while the others do not; those lines enter neither a step's verdict nor the figure. [§ A multi-project run of the load check's README](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/scripts/load-check/README.md#a-multi-project-run) has the flags, the refusals and a local dry run on two `*.localhost` tenants. No hosted multi-project run has been made yet, so [§ Capacity](#capacity) is still the one-project figure.

## Teardown

**When:** an environment is no longer needed, or is to be rebuilt from nothing.

The `destroy.yml` workflow destroys the AWS stack of the frontend. It starts on a push to the branch `deploy-evidence/destroy-staging`, or on a dispatch from the `deploy/staging` ref whose `confirm` input is exactly `destroy staging aws`; any other text skips both jobs. Each of its two jobs, `plan-destroy` and `apply-destroy`, waits for its own approval in the `staging-destroy` environment, and each checks that its plan deletes exactly the managed resources the state holds and nothing outside the module.

```bash
# Either a push of the commit whose root is to be destroyed:
git push origin <commit>:refs/heads/deploy-evidence/destroy-staging
# or, once the workflow is on the default branch, a dispatch:
gh workflow run destroy.yml --ref deploy/staging \
  -f confirm='destroy staging aws'
```

Expected: `plan-destroy` prints `supabase_root_refused=yes`, then `destroy_planned=40` and `destroy_guard=pass` on staging; `apply-destroy` applies with `Apply complete! Resources: 0 added, 0 changed, 40 destroyed.` and prints `destroy_state_after=0`. On staging this was run on 2026-11-18, started by the push, and a deploy from nothing afterwards brought the stack back with `Plan: 40 to add, 0 to change, 0 to destroy.`. A destroy that stopped part-way is finished by running the workflow again. See [§ The destroy workflow](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#the-destroy-workflow) and [§ Recovery](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#recovery).

By hand, the root is destroyed by applying a saved destroy plan whose count equals the managed resources in the state, and then reading the Resource Groups Tagging API in both regions for anything tagged with the root. The plan takes the running digest, as above, and the alert address as `TF_VAR_alert_email`:

```bash
terraform -chdir=infra/envs/staging/aws plan -destroy -input=false \
  -var "image_digest=$DIGEST" -out=tfplan
terraform -chdir=infra/envs/staging/aws apply -input=false tfplan
```

Expected: on staging, on 2026-11-14, `Plan: 0 to add, 0 to change, 40 to destroy.` and `40 destroyed` in about four and a half minutes, and an empty state. The task definition revisions stay listed as `INACTIVE` until they are deleted, and the `INACTIVE` cluster and service remain listed as residue. The image, the two parameters, the delegated zone and the execution role, which live outside this root, are kept. See [Step 16](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-16-the-destroy). The stack is brought back by one plan and one apply from the same image, `Plan: 40 to add, 0 to change, 0 to destroy.`, as in [Step 17](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-17-the-re-apply); the re-created alert topic's subscription has to be confirmed again by mail. The whole sequence is in [§ The destroy, the re-apply and the cost](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#the-destroy-the-re-apply-and-the-cost).

**The Supabase project is never destroyed by Terraform.** The Supabase root imports the project, and the module's `supabase_project` resource carries `prevent_destroy = true`, so a plan that would delete it fails. `prevent_destroy` is not kept in the state: it protects the project only while that block exists, so renaming the block needs a `moved` block and removing it needs a `removed` block that does not destroy. The destroy workflow cannot reach the Supabase root at all: the deploy role is refused its state. A plan of a Supabase root that shows a destroy or a replacement is never applied. After staging's hand destroy on 2026-11-14, the Supabase root's plan read `No changes` and the conformance probe passed every check.

## Restore

**When:** the hosted project's data is lost or damaged, by a migration, a mistaken delete or an incident, and has to be put back from a backup.

The AWS stack holds no application data of its own, so a restore concerns the Supabase project alone. Supabase makes the backups and runs the restore; this section gives what its documentation says, read on 2026-11-21, the order in which this repository's parts are applied to the restored project, and what a drill of both kinds of restore showed. The drill ran on 2026-12-03 on a throwaway project, `openvaa-scratch-drill-20261202` in `eu-north-1`, deployed from the repository and loaded with the smoke dataset: 1001 nominations and 1001 Storage objects in `public-assets`. Both restores started from its daily physical backup of 2026-12-03 at 00:42:25Z, with PITR off. The drill ran in an unattended sitting, apart from the two restores, which the operator started in the dashboard. Staging itself has not been restored.

### What Supabase keeps

[Supabase's page on database backups](https://supabase.com/docs/guides/platform/backups), read on 2026-11-21, says:

- A Pro project is backed up once a day and can be restored to any of its last 7 daily backups (Team 14, Enterprise up to 30). Projects on Postgres `15.8.1.079` and newer have physical backups, which cannot be downloaded; a copy of your own is made with `supabase db dump` or `pg_dump`.
- Point-in-time recovery (PITR) is a paid add-on of Pro, Team and Enterprise projects. It restores to a chosen second, with a worst-case recovery point of two minutes, and is priced by how far back it reaches: about 100 USD a month for 7 days. Enabling it stops the daily backups.
- **Storage objects are not in the database backup.** The database holds only their metadata, so a restore brings back no object deleted after the backup was taken.
- The daily backups keep no password of a custom role.

Staging's organisation is on the Pro plan. On staging, on 2026-11-20 at 13:55Z, the backups read of [Step 24 of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-24-the-backups-read) answered 200: PITR off, WAL-G archiving on, eight backups, all eight `COMPLETED`, in `eu-north-1`. The earliest and the latest physical backup times both came back `null`, so the answer gave no physical-backup range, and the read did not list the days the eight backups cover. The read is one `GET` of the Management API, which [Supabase's API reference](https://supabase.com/docs/reference/api/v1-list-all-backups) lists under the scope `database:read`; the token goes to `curl` on its standard input:

```bash
REF=<project-ref>
printf 'access token: '; read -rs SUPABASE_ACCESS_TOKEN; echo
printf 'header = "Authorization: Bearer %s"\n' "$SUPABASE_ACCESS_TOKEN" \
  | curl -sS -K - \
    "https://api.supabase.com/v1/projects/$REF/database/backups" \
  | jq '{region, pitr_enabled, walg_enabled,
      backups: [.backups[] | {status, inserted_at}]}'
unset SUPABASE_ACCESS_TOKEN
```

Expected: `pitr_enabled` false on a project without the add-on, and its backups each with a `status` and the time it was taken.

### What a restore does not bring back

The drill read each of these on the throwaway and on its copy:

- **Storage files.** A restore brings back rows, never files, in place and in a copy alike. In place, the row of an object deleted after the backup is listed again, but its file stays deleted and a download answers 400. An object uploaded after the backup has no row and cannot be reached through the Storage API. A copy has both buckets and a row for every object, with no file behind any of them, until the objects are copied.
- **The Edge Functions.** A copy has none. They are deployed again.
- **The API keys.** A copy has the two legacy keys, `anon` and `service_role`, and no publishable or secret key. Both are created again, under the names the functions read.
- **`storage_config`.** A copy's `storage_config` rows still point at the source project, its address and its secret key, until `bootstrap.sql` runs on the copy.
- **The auth and API settings.** A copy starts with the platform's defaults: 13 of the settings the Supabase root declares differed, signup open and the access-token hook off among them.

A restore in place keeps the project's functions, keys and settings as they were.

### Restoring in place

A restore in place replaces the project's database with the backup. Choose the closest backup taken before the damage, in the dashboard's Database > Backups, and confirm. Supabase documents that **the project is inaccessible while it restores**, for longer the larger the database, so every page of the application that reads data fails meanwhile; plan the restore for a quiet hour. With PITR, the restore is to a point in time, from the dashboard or from the Management API's [PITR restore](https://supabase.com/docs/reference/api/v1-restore-pitr-backup) (scope `database:write`):

```bash
printf 'header = "Authorization: Bearer %s"\n' "$SUPABASE_ACCESS_TOKEN" \
  | curl -sS -K - -X POST -H 'Content-Type: application/json' \
    -d '{"recovery_time_target_unix": <unix seconds>}' \
    "https://api.supabase.com/v1/projects/$REF/database/backups/restore-pitr"
```

Expected: status 201, and the dashboard's notice once the restore is done. Afterwards, from what the database holds and what it does not:

- Migrations pushed after the backup's time are gone, and so are their rows in the migration history, so `infra/scripts/push-migrations.sh` lists them as pending again and pushes them ([§ The Supabase project](/developers-guide/deployment#the-supabase-project) of the guide); the next deploy pushes them too.
- The rows `infra/scripts/bootstrap.sql` writes are back at their values of the backup's time. Run the script again if the secret key or the project's address has changed since.
- Accounts created after the backup's time are gone with it.
- An object deleted after the backup's time has its row back and its file still gone, so a download answers 400. An object uploaded after it has no row and cannot be reached through the Storage API.
- The project's auth and API settings, its keys, its functions and their secrets are not in the database and stay as they were, and a plan of the Supabase root is the check: it reads `No changes`.

On a throwaway project, on 2026-12-03, a restore in place of its daily backup left an anonymous read every 5 seconds failing once, 5 s of downtime at that resolution, and the project afterwards held what the list above says; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations).

### Restoring to a new project

**Warning: take the settings out of the Supabase root's state together with the project.** If only `module.supabase.supabase_project.this` leaves the state, the plan updates `module.supabase.supabase_settings.this` in place, and with the Supabase provider 1.11.0 that update keeps the resource on the ref it was created for. The apply then rewrites the **old** project's auth and API settings, and the new project keeps the platform's defaults, with signup open and the access-token hook off. The drill did exactly that on 2026-12-03, and the plan after its apply still read one change, the settings' `project_ref`. Step 1 below takes both resources out.

Restoring to a new project keeps the damaged project as it is, which Supabase advises when its present data is still wanted. [Supabase's page on restoring to a new project](https://supabase.com/docs/guides/platform/clone-project), read on 2026-11-21, marks the feature Beta and says that it needs a paid plan with physical backups, and that it starts from the source project's Database > Backups > "Restore to a New Project". The new project is in the source's region and gets the schema, the data, the roles, the auth users and the encryption root key, and none of the Realtime and extension settings. Extensions that call out, `pg_net` among them, run from the moment the restore completes. The drill's copy held what [§ What a restore does not bring back](#what-a-restore-does-not-bring-back) lists: both buckets and a row for every object, with no file behind them, no Edge Function, the two legacy keys and no publishable or secret key, the auth and API settings at the platform's defaults, and `storage_config` rows pointing at the source.

The new project is then brought up in the repository's order, the order of [§ The Supabase project](/developers-guide/deployment#the-supabase-project) of the guide, with the keys created between the functions and the bootstrap:

1. **The Supabase root.** Write the new project's ref and name into the root's `terraform.tfvars` and commit it; the deploy workflow reads the ref from that file. Take the old project and its settings out of the root's state; neither command deletes anything on Supabase:

   ```bash
   terraform state rm module.supabase.supabase_project.this
   terraform state rm module.supabase.supabase_settings.this
   ```

   While the send-email hook is off, the root also holds `module.supabase.supabase_settings.smtp_secret[0]`, a settings resource on the same ref; take it out too. The drill's root, with the hook on, had none. Then plan and apply as in the guide: the root's `import` block imports the new project, and the apply creates its auth and API settings and its hooks on the new project, replaces the function secrets and, only while the send-email hook is off, writes the auth service's SMTP settings. Read the plan first. It holds one import of the new project by its ref, `supabase_settings.this` created, never updated in place, the function secrets replaced, and no project destroyed. The copy has the legacy keys enabled, so a root that declares `legacy_api_keys_enabled = false`, as staging's does, also plans that update on the imported project; the drill's root left it unset. After the apply, a second plan reads `No changes`.

2. **The functions.** Deploy them from a work directory linked to the new ref.

3. **The publishable key and the secret key.** Create both on the new project under the names the root gives the functions, `functions_publishable_key_name` and `functions_secret_key_name` of its `terraform.tfvars`, `default` when unset. `bootstrap.sql` needs the secret key, the functions read both by those names, and the frontend needs the publishable key. The call is step 1 of [§ The publishable key and the secret key](#the-publishable-key-and-the-secret-key), with an access token that has the `secrets:write` scope:

   ```bash
   for body in '{"type":"publishable","name":"<publishable name>"}' \
     '{"type":"secret","name":"<secret name>",
       "secret_jwt_template":{"role":"service_role"}}'; do
     printf 'header = "Authorization: Bearer %s"\n' "$SUPABASE_ACCESS_TOKEN" \
       | curl -sS -K - -o /dev/null -w 'create_http=%{http_code}\n' \
         -X POST -H 'Content-Type: application/json' -d "$body" \
         "https://api.supabase.com/v1/projects/$REF/api-keys?reveal=false"
   done
   ```

   Expected: `create_http=201` twice, and `GET /v1/projects/{ref}/api-keys?reveal=false` listing both names beside the legacy keys. Read the two values when step 4 and the frontend need them, with `?reveal=true`, into a file only you can read.

4. **`bootstrap.sql`**, with `BOOTSTRAP_STORAGE_URL` and the secret key of the new project as `SUPABASE_SECRET_KEY`, before the new project takes any write. The copied `storage_config` rows still hold the old project's address and key, and the storage cleanup triggers send their deletes there through `pg_net`.
5. **The Storage objects.** Check that both buckets, `public-assets` and `private-assets`, exist; the copy brings them as rows of `storage.buckets`. The migration that creates them is recorded as applied in the copy and does not run again, so a missing bucket is created by hand with the settings of `apps/supabase/supabase/schema/400-storage.sql`. Every object already has its row in the copy and no file. Copy the files of both buckets from the old project to the new one: list the objects from the old project's `storage.objects`, download each from the old project's Storage API and upload it to the new one with `x-upsert: true`, both with the projects' secret keys. An object deleted from the old project after the backup has a row in the copy and no file anywhere, so its download answers 400 and its row stays behind with no file.

Last, point the frontend at the new project: overwrite the publishable key parameter with the new project's publishable key as in [§ The two parameters](#the-two-parameters), set `PUBLIC_SUPABASE_URL` in the AWS root's `environment_values`, and deploy. The conformance probe of [Step 23](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-23-the-conformance-probe) is the check that the new project serves what the repository declares.

On 2026-12-03, the same backup restored to a new project was `ACTIVE_HEALTHY` within 339 s and, brought up in the order above with the settings taken out of the state as the warning says, served the smoke election from a production build of the frontend and passed the conformance probe; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations). Without the drill's own stop to correct step 1, the restore took about 22 minutes from the confirm to the served page, 884 s of it for the copy of the objects.

## Secret rotation

**When:** a secret has leaked or may have, someone who held it leaves, or a scheduled rotation is due.

Each procedure below says what the secret protects, where it lives, how it reaches what uses it, the steps in order, what breaks in between and the check afterwards. Every command takes the secret at a prompt, on standard input or from a file only you can read, so that no value reaches a command line, the process list or a shell history, and no step prints one. Of these procedures, four were carried out on staging, each with its window or its propagation measured: the origin header secret's on 2026-11-20, the publishable and secret keys' on 2026-12-01, and the database password's and the identity-callback server secret's on 2026-12-02. The others are written from the mechanism in the files they name.

### The rotation script

`infra/scripts/rotate-secret.sh` runs the procedures below that can be run without a step in another party's console, and checks each step's answer before the next. It stops at the first answer that differs, names the step in a `failed=<step>` line, and writes every result to a log file, without any secret value. Run it from the repository's root, in a shell signed in to the AWS account and with the Supabase root's `TF_VAR_` variables set as for any plan of it. `infra/scripts/rotate-secret.sh --help` lists the options.

| Procedure           | What it runs                                                                                                          | Section                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `status`            | Reads the age of each parameter of the frontend and names the ones older than `--max-age-days`. Changes nothing       |                                                                               |
| `parameter`         | Overwrites one hand-made parameter with a value typed at the prompt, starts new tasks, reads the health check         | [§ The two parameters](#the-two-parameters)                                   |
| `origin-header`     | Applies the replacement only when the plan holds exactly its three changes, and measures the window of `403` answers  | [§ The origin header secret](#the-origin-header-secret)                       |
| `identity-callback` | Makes the value, sets both sides, and checks that the function takes the new value and refuses the old                | [§ The identity-callback server secret](#the-identity-callback-server-secret) |
| `database-password` | Makes the password, sets it, checks that it connects and that the old one is refused, sets the deploy job's secret    | [§ The database password](#the-database-password)                             |
| `smtp-key`          | Replaces the key and applies the Supabase root with the new credential at once                                        | [§ The SES SMTP key](#the-ses-smtp-key)                                       |
| `access-token`      | Checks the new token, sets the deploy job's secret, and checks that the old token is refused once you have revoked it | [§ The Supabase access token](#the-supabase-access-token)                     |

A plan is applied only when it changes exactly what the procedure names; any other plan is listed by resource and action, and nothing is applied. The publishable and secret keys and the bank sign-in keys stay by hand: the old key's deletion cannot be undone, and a bank sign-in key is registered with the identity provider. The script is tested against stand-ins of the tools (`infra/scripts/rotate-secret.test.ts`), so make its first real run on a staging deployment. Which keys a deployment holds, and how often each is changed, is listed in [`security/KEYS.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/security/KEYS.md).

### The two parameters

`PUBLIC_SUPABASE_PUBLISHABLE_KEY`, the Supabase project's publishable key, and `ANALYTICS_POSTHOG_KEY`, the PostHog project key the analytics relay forwards events with, are SecureStrings of the AWS parameter store under `/openvaa/<your-environment>/frontend/`, created by hand outside Terraform. Both are `parameter` entries of [`task-environment.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/modules/frontend-service/task-environment.json), and the module's `container_secrets` in `infra/modules/frontend-service/main.tf` gives the task definition each parameter's unversioned ARN. ECS reads the value **when a task starts**, so a running task keeps the value it started with, and a new value reaches only tasks started after it was written.

1. Overwrite the value, typed at the prompt. AWS refuses tags on an overwrite, and the parameter keeps its own:

   ```bash
   P=/openvaa/<your-environment>/frontend
   N=PUBLIC_SUPABASE_PUBLISHABLE_KEY   # or ANALYTICS_POSTHOG_KEY
   printf '%s: ' "$N"; read -rs V; echo
   printf '%s' "$V" | aws ssm put-parameter --name "$P/$N" \
     --type SecureString --value file:///dev/stdin --overwrite
   echo "put_exit=$?"; unset V
   ```

2. Start new tasks. The first route is a deploy: push a new commit to `deploy/staging`, whose new image makes a new task definition and so a rollout. Without a new commit, a forced new deployment of the service starts new tasks from the same task definition:

   ```bash
   C=openvaa-staging; S=openvaa-staging-frontend   # your cluster and service
   aws ecs update-service --cluster "$C" --service "$S" \
     --force-new-deployment --query 'service.serviceName' --output text
   aws ecs wait services-stable --cluster "$C" --services "$S"
   echo "stable_exit=$?"
   ```

In between, tasks started before step 1 hold the old value, and tasks started after it, by a scale-out or by the rollout, the new one; a rollout runs both side by side for a while. If the old value stops working before the rollout has replaced the old tasks, as a publishable key deleted too early does, the old tasks fail with it until then. Expected afterwards: the rollout steady, `/api/health` answering 200 through the public name, and a plan of the AWS root with the running digest reading `No changes.`. See [Step 2 of the AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-2-the-two-parameters).

### The origin header secret

The load balancer forwards a request to the tasks only when it carries the origin header with the value CloudFront sends, and answers every other request with a fixed 403, so the tasks are reached through CloudFront alone. The value is one `random_password`, `origin_verify` in `infra/modules/frontend-service/origin.tf`, kept in the AWS root's state. Two resources read it: the listener rule `from_cloudfront` in the same file, whose header condition forwards, and the origin's `custom_header` of the distribution in `edge.tf`.

The rotation is one plan and one apply of the AWS root, with the running digest and the password replaced, `T` and `DIGEST` set as in [§ Election-day scaling](#election-day-scaling). The staging root instantiates the module as `module "frontend"`, so the address is `module.frontend.random_password.origin_verify`:

```bash
terraform -chdir="$T" plan -input=false -var "image_digest=$DIGEST" \
  -replace=module.frontend.random_password.origin_verify -out=tfplan
terraform -chdir="$T" apply -input=false tfplan
```

Apply the plan only if it changes exactly three things: the password replaced, the listener rule updated (or replaced) and the distribution updated. Make no deploy meanwhile. Terraform updates the listener rule and the distribution in parallel, since nothing orders them: the rule takes the new value within seconds, while the distribution's change reaches the edge locations over minutes, and the apply waits until it reads deployed. **In between, a request an edge location forwards with the old value is answered 403**, so a short window of 403s through the public name is expected. Poll `/api/health` once a second from before the apply until ten minutes after it, and keep the workstation awake, so that the window is measured; only health that is not back to 200 by then, or any 5xx, is a failure. The step's recovery is in the runbook.

On staging, on 2026-11-20, the plan read `Plan: 1 to add, 2 to change, 1 to destroy.`: the password replaced, the listener rule and the distribution updated in place, and nothing else. The apply exited 0 and completed at 21:44:56Z. The poll, with no gap over 3 seconds, read **5 answers of 403 from 21:44:14Z to 21:44:19Z, a window of 5 seconds**, which closed 37 seconds before the apply did, and no 5xx; health was 200 for the rest of the ten minutes. The window is what the edge location this one workstation reached saw; another edge location takes the new value at its own moment within the apply. A plan of the same digest afterwards read `No changes.`, which reads the listener rule and the distribution back from AWS, the value's hash had changed, and `/api/health` through CloudFront answered 200, so the header CloudFront sends is the one the rule forwards. The three requests sent to the load balancer directly, without the header, with a wrong value and with the right one, got no answer at all (`000`, curl exit 28): its security group admits CloudFront's addresses only, so they never reached the listener rule. The rule's own 403 to a direct request was read in Step 9, through an address opened for that step and closed after it. The value was never printed. See [Step 19 of the AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-19-the-origin-header-secret-rotated) and its [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#observations).

### The SES SMTP key

The SMTP credential is how the Edge Functions send mail through SES, and Supabase Auth too while the send-email hook is off: invitations, sign-in links and password recovery all depend on it. It is the access key `aws_iam_access_key.smtp` of the SMTP user in `infra/modules/mail-ses/smtp.tf`, kept in the zone-and-mail root's state; the root's outputs `smtp_username` (the key's id) and `smtp_password` (the SMTP password SES derives from the key's secret) are what the operator reads into `TF_VAR_smtp_user` and `TF_VAR_smtp_password` for the Supabase root. That root sends them to the Edge Functions as `SMTP_USER` and `SMTP_PASS`, and to the auth service's SMTP settings through `supabase_settings.smtp_secret` in `infra/modules/supabase/main.tf` only while `enable_send_email_hook` is `false`.

1. Replace the key in the zone-and-mail root, where the staging root calls the module `mail_ses`:

   ```bash
   D=infra/envs/<your-environment>/dns-mail
   terraform -chdir="$D" plan -input=false \
     -replace=module.mail_ses.aws_iam_access_key.smtp -out=tfplan
   terraform -chdir="$D" apply -input=false tfplan; rm -f "$D/tfplan"
   ```

   Expected: `Plan: 1 to add, 0 to change, 1 to destroy.`, the access key alone.

2. At once, apply the Supabase root with the new outputs read into the two variables, with the commands of [§ The Supabase project](/developers-guide/deployment#the-supabase-project) of the guide. Expected: the plan updates the function secrets, and the auth service's SMTP credential too while the send-email hook is off, and a second plan reads `No changes`.

The replacement deletes the old key before it creates the new one, and the module sets no other order, so **every mail fails from the first apply until the second**: run both in one sitting, at a quiet hour. The plan files hold the credential in clear text and are removed after each apply. Afterwards, send one mail that the stack sends, such as a password recovery to your own address, and follow it.

### The function secrets

`supabase_edge_function_secrets.this` in `infra/modules/supabase/function-secrets.tf` writes the Edge Functions' secrets from the Supabase root's inputs and, for the default of `ASSETS_URL`, the Supabase project's ref. The Function secrets rows of [Hosted Supabase settings](/developers-guide/deployment/hosted-settings#the-settings) list each with its input. That resource is their only writer, and the values are kept in the root's state in clear text, which is why the state is in the encrypted bucket. Most of them are configuration. Four are secrets, and each protects something of its own: `SMTP_USER` and `SMTP_PASS` let a function send mail through SES as the stack ([§ The SES SMTP key](#the-ses-smtp-key)); `IDENTITY_CALLBACK_SERVER_SECRET` admits the frontend server's calls to `identity-callback` ([§ The identity-callback server secret](#the-identity-callback-server-secret)); and `IDENTITY_PROVIDER_DECRYPTION_JWKS` is the private half of the encryption pair with which the frontend server and `identity-callback` decrypt the provider's ID tokens. The frontend task holds the last two as parameters too, and the provider holds the public half of the encryption pair, so these change on every side that holds them ([§ Identity provider settings](/developers-guide/deployment#identity-provider-settings) of the guide). To change one, change its input and plan and apply the Supabase root as the guide does. [Supabase documents](https://supabase.com/docs/guides/functions/secrets) that functions read a new secret at once, with no new deploy, so one apply leaves no window but the SMTP one above and that of a value the frontend task holds too, which lasts until its new tasks serve. Expected: a second plan reads `No changes`, and the read-back of [Step 18 of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-18-the-settings-and-the-function-secrets) lists the secrets by name, never by value.

### The identity-callback server secret

`IDENTITY_CALLBACK_SERVER_SECRET` proves to the `identity-callback` function that a call comes from the frontend server: the server's `constants.IDENTITY_CALLBACK_SERVER_SECRET` (`apps/frontend/src/lib/server/constants.ts`) is sent in the `x-identity-callback-secret` header by the bank-authentication callback, and the function refuses every call whose header does not match its own value. The same secret keys three more things: the credential the server presents to `voter-session`, the signature of the visit cookie, and the signed state and the PKCE verifier of a bank sign-in. The two sides must hold the same value. With bank authentication on, the Supabase root sends it to the function from `TF_VAR_identity_callback_server_secret`, and the AWS task reads it from its parameter of that name ([§ Identity provider settings](/developers-guide/deployment#identity-provider-settings) of the guide); neither root reads the other's. With bank authentication off, neither side holds it and there is nothing to rotate; such a deployment counts no visits against a plan.

Keep the old value and make one new value, each in a file that only you can read, and set the new one on both sides back to back. `P` is the AWS root's `parameter_path`:

```bash
L=$(umask 077; mktemp -d)
N=IDENTITY_CALLBACK_SERVER_SECRET
(umask 077; aws ssm get-parameter --name "$P/$N" --with-decryption \
  --query Parameter.Value --output text > "$L/old")
(umask 077; openssl rand -hex 32 > "$L/callback")
```

1. Overwrite the parameter `IDENTITY_CALLBACK_SERVER_SECRET` with the file's value, as the publishable key is overwritten in [§ The two parameters](#the-two-parameters), here from the file: `aws ssm put-parameter --name "$P/$N" --type SecureString --value file:///dev/stdin --overwrite < "$L/callback"`.
2. At once, in the Supabase root's shell, `export TF_VAR_identity_callback_server_secret="$(cat "$L/callback")"`, then plan into a saved plan and apply it. Apply only a plan that updates `supabase_edge_function_secrets.this` in place, keeps its secret names and changes the one value `IDENTITY_CALLBACK_SERVER_SECRET`, and nothing else.
3. Start new tasks, as in [§ The two parameters](#the-two-parameters), and wait for the service to be stable.
4. Check the function with both values. A call with an empty JSON body and the new value passes the secret check and is refused for its body, `400` with the result `bad_request`; the old value is refused at the secret check, `401` with the result `refused`:

   ```bash
   F="https://$REF.supabase.co/functions/v1/identity-callback"
   call() {
     printf 'header = "x-identity-callback-secret: %s"\n' "$(cat "$1")" \
       | curl -sS -K - -o "$L/answer.json" -w '%{http_code} ' -X POST \
         -H 'Content-Type: application/json' --data-binary '{}' "$F"
     jq -r '.result' "$L/answer.json"
   }
   call "$L/callback"   # expected: 400 bad_request
   call "$L/old"        # expected: 401 refused
   ```

   That covers `identity-callback` only. `voter-session` takes a credential derived from the secret, the HMAC-SHA-256 of `openvaa/voter-session/credential/v1` under it, in base64url, in the same header. With the credential of the new value it must not answer 401: an empty JSON body is refused for naming no project, `400` with the status `bad-request`, and the credential of the old value is `401` with `unauthorized`:

   ```bash
   V="https://$REF.supabase.co/functions/v1/voter-session"
   derive() {
     python3 - "$1" <<'PY'
   import base64, hashlib, hmac, sys
   key = open(sys.argv[1]).read().strip().encode()
   mac = hmac.new(key, b'openvaa/voter-session/credential/v1', hashlib.sha256)
   print(base64.urlsafe_b64encode(mac.digest()).rstrip(b'=').decode())
   PY
   }
   visit() {
     printf 'header = "x-identity-callback-secret: %s"\n' "$(derive "$1")" \
       | curl -sS -K - -o "$L/answer.json" -w '%{http_code} ' -X POST \
         -H 'Content-Type: application/json' --data-binary '{}' "$V"
     jq -r '.status' "$L/answer.json"
   }
   visit "$L/callback"   # expected: 400 bad-request
   visit "$L/old"        # expected: 401 unauthorized
   rm -rf "$L"
   ```

   `password-sign-in` takes a credential derived the same way from `openvaa/password-sign-in/credential/v1`. While it refuses the server, the server signs in at the auth service directly and logs that the function did not answer, so no sign-in waits for it.

In between, the running tasks send the old value. The function takes the new one during the apply, so from the apply until the new tasks serve, every bank identification is refused by the function and ends on the error screen with `configuration_error`; keep steps 1 and 2 back to back too, since a task a scale-out starts between them holds the new value while the function still has the old. A bank sign-in begun before the rotation ends on the error screen, because its state and verifier were made with the old value, and each browser's visit is counted once more after it, because the visit cookie it holds no longer verifies. Expected afterwards: the two answers above, a second plan of the Supabase root that reads `No changes`, and `/api/health` answering 200. One identification through the provider, which signs in, is the check of the whole path; it needs a person at the provider's test login.

On staging, on 2026-12-02, a rotation by this route left a window of **156 seconds at most**, from the apply until the rollout was stable, in which the running task could send a value the function refuses, and a poll once a second through it saw no 5xx; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations).

### The database password

The password of the `postgres` role opens a database connection as the role that owns the application's tables and runs the migrations, so whoever holds it can read and change every row and the schema itself. It lives in the Supabase project. The Supabase root's `database_password` variable is required by the provider but never sent: the project resource ignores changes to it (`ignore_changes` in `infra/modules/supabase/main.tf`), so a new password needs no Terraform change. It is used by the deploy job, as the `staging` environment's secret `SUPABASE_DB_PASSWORD`, to link the project, push the migrations and check the deployment settings, and by the operator's shells for `psql`, the migrations and the bootstrap.

1. Make the new password in a file only you can read, and set it through the Management API's `PATCH /v1/projects/{ref}/database/password`, with an access token that has the scope `database:write`. The body comes from a file, and the access token from a header on standard input, as in [§ What Supabase keeps](#what-supabase-keeps). The dashboard's Database Settings reset the password too. [Supabase documents](https://supabase.com/docs/guides/database/postgres/roles) that the change causes no downtime and that its own services follow it.

   ```bash
   L=$(umask 077; mktemp -d)
   (umask 077; openssl rand -base64 48 | tr -dc 'A-Za-z0-9' \
     | cut -c 1-40 > "$L/password")
   jq -n --rawfile p "$L/password" '{password: ($p | rtrimstr("\n"))}' \
     > "$L/body.json"
   printf 'header = "Authorization: Bearer %s"\n' "$SUPABASE_ACCESS_TOKEN" \
     | curl -sS -K - -o /dev/null -w 'patch_http=%{http_code}\n' \
       -X PATCH -H 'Content-Type: application/json' \
       --data-binary @"$L/body.json" \
       "https://api.supabase.com/v1/projects/$REF/database/password"
   rm -f "$L/body.json"
   ```

   Expected: `patch_http=200`.

2. Check over the session pooler, as the deploy job connects, that the new password connects and the old one is refused. The host is the session pooler's, from the dashboard's Connect dialog ([Step 15 of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-15-the-connection-psql-uses)), and the connection is verified against the root certificate committed under `infra/certs`:

   ```bash
   printf 'session pooler host: '; read -r PGHOST; export PGHOST
   export PGPORT=5432 PGUSER="postgres.$REF" PGDATABASE=postgres
   export PGCONNECT_TIMEOUT=10 PGSSLMODE=verify-full
   export PGSSLROOTCERT=infra/certs/supabase-root-2021-ca.crt
   PGPASSWORD=$(tr -d '\n' < "$L/password") \
     psql -X -w -At -c 'select 1'; echo "new_exit=$?"
   printf 'old password: '; read -rs OLD; echo
   PGPASSWORD=$OLD psql -X -w -At -c 'select 1'; echo "old_exit=$?"
   unset OLD
   ```

   Expected: `1` and `new_exit=0`, then a refused authentication and an `old_exit=` other than 0. Repeat the pair a few seconds apart until both hold; if the new password does not connect within a few minutes, set the old one back by the same call and stop.

3. Set the deployment environment's secret from the file, then the store you keep the password in, and only then remove the directory:

   ```bash
   tr -d '\n' < "$L/password" \
     | gh secret set SUPABASE_DB_PASSWORD --env staging
   rm -rf "$L"   # once the store holds the new password
   ```

4. Plan the Supabase root with the new password as `TF_VAR_database_password`. Expected: no change, since the project resource does not send it.

From step 1 until step 3, everything that connects with the old password is refused: the deploy job at its link and its migrations push, and an operator's shell until it reads the new one. Make no deploy meanwhile. Expected afterwards: the next deploy passes its migrations push and its settings check on the new password.

On staging, on 2026-12-02, a change by this route left no window for the deploy job: the new password connected at the first try, the old one was refused one second later, the environment's secret was set two seconds after the `PATCH` with no deploy in between, and the deploy runs that followed connected with the new password; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations).

### The publishable key and the secret key

Neither key is a JWT, so rotating one signs nobody out, and the Edge Functions follow the name the Supabase root gives each key ([Environment variables § The Supabase keys](/developers-guide/configuration/environmental-variables#the-supabase-keys), [Edge Functions § Configuration](/developers-guide/backend/edge-functions#configuration)).

[Supabase's page on API keys](https://supabase.com/docs/guides/api/api-keys), read on 2026-11-25, says that the gateway answers `401` to a request that carries a secret key and whose `User-Agent` is a browser's, on `localhost` too. The local stack's gateway does not make this check, so a secret key misplaced into browser code is refused only on a hosted project. Never put the secret key where the publishable key belongs.

[Supabase's page on rotating a leaked key](https://supabase.com/docs/guides/security/rotate-leaked-api-keys), read on 2026-11-21, rotates a key by creating a new one and deleting the old one. Because the functions read a key by name, each kind gets a new key under a name of its own, every consumer and the functions' name are switched to it, and the old key is deleted last. A key named `default`, the name a new project gives both of its keys, is rotated the same way. The Management API calls below take an access token with the `secrets:write` scope (fine-grained `api_gateway_keys_write`), sent from a header file that only you can read, never on a command line. For each kind, in this order:

1. **Create the new key.** `POST /v1/projects/{ref}/api-keys?reveal=true` with the body `{"type":"publishable","name":"<name>"}`, or for the secret key `{"type":"secret","name":"<name>","secret_jwt_template":{"role":"service_role"}}`, the answer written into a file that only you can read, since it holds the new key. A name matches `^[a-z_][a-z0-9_]*$`, the rule the Supabase provider and the root's variables check, and differs from the name in use; staging uses `publishable_<yyyy>_<mm>` and `secret_<yyyy>_<mm>`. `GET /v1/projects/{ref}/api-keys?reveal=false` lists it, with no value. The dashboard's API keys settings create a key too. The old key keeps working.
2. **Switch the consumer:**
   - **The publishable key:** overwrite the parameter `PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the new key and start new tasks, as in [§ The two parameters](#the-two-parameters). A page a browser loaded before the switch keeps sending the old key until it is reloaded.
   - **The secret key:** run `infra/scripts/bootstrap.sql` again with the new key as `SUPABASE_SECRET_KEY`, typed at the prompt, as in the guide's bootstrap. It replaces the `secret_key` row. The script refuses a shell that sets only the former variable, `SUPABASE_SERVICE_ROLE_KEY`, and a value that is neither a secret key nor a service-role JWT, such as the publishable key pasted by mistake.
3. **Name it for the functions.** Set `functions_publishable_key_name` or `functions_secret_key_name` in the Supabase root's `terraform.tfvars` to the new name, then plan and apply that root. Apply only a plan that updates `supabase_edge_function_secrets.this` in place and changes that one secret, `FUNCTIONS_PUBLISHABLE_KEY_NAME` or `FUNCTIONS_SECRET_KEY_NAME`; a second plan reads no change. Apply only a name that a key of that kind on the project has: a name no key of that kind has makes the functions throw an error naming the variable and the entry. Commit the file, so that a later apply does not send the functions back to the old name.
4. **Check, before anything is deleted.** The functions' log names the new entry, such as `[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry secret_2026_11`, and holds no legacy read. Read it through `GET /v1/projects/{ref}/analytics/endpoints/logs`, a query of `function_logs` for the `[api-keys]` lines over at most 24 hours, or in the dashboard's function logs. A function logs a kind only when it reads that key: a `check-code` call of `account-access` reads the secret key, and a `confirm-address` call with no access token, answered 401, reads the publishable key. `check-code` must answer below 500 and, for the secret key, a test object uploaded to Storage with the new key must be deleted by the cleanup trigger. If a check fails, set the old name back, apply, and stop with the old key in place.
5. **Delete the old key.** `DELETE /v1/projects/{ref}/api-keys/{id}`, with the old key's id from the list. This cannot be undone. From here, anything still holding it is refused: a browser page loaded before step 2, or a storage cleanup delete from a row that was not replaced, which then leaves its object behind.

The `check-code` calls count against `account-access`'s per-caller limit, 30 requests in 10 minutes per address ([§ The per-caller limit of account-access](/developers-guide/deployment#the-per-caller-limit-of-account-access)). A 429 there is that limit, not a key failure: the function takes the caller's slot through its admin client, so a secret key it cannot use answers 500. A `check-code` poll once a second from one workstation spends the limit within a minute. Stop such a poll and wait out the `Retry-After` before the conformance probe, whose own `check-code` call must be answered 200.

Expected afterwards: voter pages show their data, and the conformance probe of [Step 23](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-23-the-conformance-probe) passes, its key-model note naming the new keys alone and the legacy keys disabled.

On staging, on 2026-12-01, both kinds were rotated by this route, from the two keys named `default` to `publishable_2026_11` and `secret_2026_11`, and a poll once a second from the first create to the last delete read no refused voter read, no refused storage cleanup and no 5xx, so neither kind had a window, though the poll does not measure a browser page loaded before the switch; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations).

**The legacy keys.** The legacy `anon` and `service_role` keys, JWTs signed with the project's legacy JWT secret, are enabled or disabled by the Supabase root's variable `legacy_api_keys_enabled` and an apply of that root, never in the dashboard: `false` disables them, `true` enables them again, and leaving it unset (`null`) leaves the project's state unmanaged, so Terraform writes nothing. The Supabase module passes it to `supabase_project.this`, which is then the switch's only writer. Supabase's [migration guide](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), read on 2026-11-25, says that a disable can be undone by enabling the keys again. The provider marks the field deprecated, to be removed once the transition to publishable and secret keys is complete; the declaration goes in the provider upgrade that drops it. To enable the keys again, set `legacy_api_keys_enabled = true` in the root's `terraform.tfvars`, plan, and apply only a plan whose one change is that attribute of `supabase_project.this`.

On staging, on 2026-11-29, the legacy keys were disabled by this route, and staging's `terraform.tfvars` declares `legacy_api_keys_enabled = false`: a read with the legacy `anon` key, repeated every five seconds after the apply, was refused with `401` 85 seconds after the first try, the publishable key and the secret key kept working, and the keys have not been enabled again; see the [Observations of the Supabase runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#observations).

### The Supabase access token

The access token is a personal token of the operator's Supabase account, and it reaches every project of that account, not one alone. The deploy job holds it as the `staging` environment's secret `SUPABASE_ACCESS_TOKEN`, to link the project, push the migrations and deploy the functions; the operator's shells give it to the Supabase provider, the CLI and the Management API reads.

1. Create a new token in the dashboard's account tokens page.
2. Update the GitHub secret, typed at the prompt, and the store you keep it in:

   ```bash
   gh secret set SUPABASE_ACCESS_TOKEN --env staging
   ```

3. Revoke the old token on the same page.

Nothing breaks in between, as long as the old token is revoked last. Expected afterwards: the backups read of [§ Restore](#what-supabase-keeps) answers with the new token, and the next deploy passes its functions step.

### The GitHub secrets

The repository's workflows use six stored secrets. `GITHUB_TOKEN`, which GitHub issues for each run, is not one of them. Each is updated with `gh secret set <name>`, with `--env staging` for an environment secret, and its value typed at the prompt.

| Secret                      | Where                                        | What it is for                                                         | Used by                                                    | Rotation                                                                                                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ALERT_EMAIL`               | The `staging` environment and the repository | The address of the alert topic's subscription, as `TF_VAR_alert_email` | `deploy.yml` and the pull-request plan of `infra-plan.yml` | Set both; the next apply changes the subscription, which is confirmed again by mail                                                                                                                                                                                                            |
| `SUPABASE_ACCESS_TOKEN`     | The `staging` environment                    | The Supabase CLI and provider in the deploy job                        | `deploy.yml`                                               | [§ The Supabase access token](#the-supabase-access-token)                                                                                                                                                                                                                                      |
| `SUPABASE_DB_PASSWORD`      | The `staging` environment                    | The link, the migrations push and the settings check in the deploy job | `deploy.yml`                                               | [§ The database password](#the-database-password)                                                                                                                                                                                                                                              |
| `SMOKE_CONTESTANT_EMAIL`    | The `staging` environment                    | The smoke contestant's address, for the deployed smoke run             | `deploy.yml`                                               | With the password                                                                                                                                                                                                                                                                              |
| `SMOKE_CONTESTANT_PASSWORD` | The `staging` environment                    | The smoke contestant's password                                        | `deploy.yml`                                               | Give the user a new password, then update this secret and the keychain item `openvaa-staging-smoke-contestant` that `yarn test:e2e:deployed` reads ([Step 22](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/supabase/README.md#step-22-the-smoke-dataset)) |
| `TURBO_TOKEN`               | The repository                               | Turborepo's remote cache, outside the deployment                       | `docs.yml`, `release.yml`                                  | A new token, the secret, then the old token revoked                                                                                                                                                                                                                                            |

The environments and their settings are listed in [§ The environments and their settings](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#the-environments-and-their-settings) of the infrastructure README.

## SES: sandbox and production access

**When:** once, after the mail root's identity has verified, on an AWS account that has never sent mail through SES in the stack's region.

A new AWS account starts in the SES sandbox, which is set per account and per region. AWS documents that a sandboxed account sends only to verified addresses and domains or to the mailbox simulator, at most 200 messages in 24 hours and one a second, so invitations and password recovery reach nobody else until production access is granted. First read the account:

```bash
aws sesv2 get-account --region <region> --output json \
  | jq '{ProductionAccessEnabled, SendingEnabled, SendQuota}'
```

If `ProductionAccessEnabled` is `true`, file nothing: a new request would overwrite the account's contact details. Otherwise, with the account's suppression list taking bounces and complaints, file the production-access request:

```bash
aws sesv2 put-account-details --region <region> \
  --production-access-enabled --mail-type TRANSACTIONAL \
  --website-url https://<your-domain> \
  --use-case-description '<what is sent, and how much>' \
  --additional-contact-email-addresses <your-address> \
  --contact-language EN
```

Expected: the command exits 0 and AWS Support answers the request; AWS documents an initial response within 24 hours. While the account waits in the sandbox, verify your own mailbox by hand, so that the stack's mail can be followed to it, and follow the link in the mail SES sends:

```bash
aws sesv2 create-email-identity --region <region> \
  --email-identity <your-address>
```

No personal address is written into Terraform or the repository. On staging, on 2026-10-22, the account read showed production access already enabled in `eu-north-1`, with sending enabled and a 24-hour quota of 50000, so no request was filed and no mailbox was verified: for a fork with a new account, the request is the first step. See [Step 8](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-8-the-production-access-request) and [Step 9](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#step-9-your-own-mailbox-for-the-sandbox) of the mail runbook, and its [Observations](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/dns-mail/README.md#observations).

## Retention periods

**When:** once when a deployment is set up, and again whenever a period changes. Until a period is set, the store it names is kept without limit.

The daily clean-up removes feedback, invitations, sign-in accounts with no access, audit log rows and mailings once they are older than the deployment's five periods ([Retention and account deletion](/developers-guide/backend/authentication#retention-and-account-deletion)). `infra/scripts/retention.sql` sets and reads them. Run it as the database owner, with the connection in the libpq variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, `PGPASSWORD`):

```bash
RETENTION_FEEDBACK_DAYS=365 \
  RETENTION_INVITATION_DAYS=180 \
  RETENTION_UNUSED_ACCOUNT_DAYS=90 \
  RETENTION_AUDIT_LOG_DAYS=365 \
  RETENTION_MAILING_DAYS=180 \
  psql -X -f infra/scripts/retention.sql
```

| Variable                        | Days kept                                                           |
| ------------------------------- | ------------------------------------------------------------------- |
| `RETENTION_FEEDBACK_DAYS`       | A feedback row, from when it was stored                             |
| `RETENTION_INVITATION_DAYS`     | An invitation, from its claim or its expiry                         |
| `RETENTION_UNUSED_ACCOUNT_DAYS` | A sign-in account with no access, from its last sign-in; at least 7 |
| `RETENTION_AUDIT_LOG_DAYS`      | A row of the admin audit log                                        |
| `RETENTION_MAILING_DAYS`        | A sent or stopped mailing with its recipient rows                   |

Each value is a whole number of days, or `none` to keep the store without limit. A variable that is not given leaves the stored period as it is, so a run with none of them only reads.

**Check:** the script prints the five periods as they are stored, each a number or `none`, and then how many rows of each store the next daily clean-up would remove. The count of accounts is an upper bound. Read the counts before the first clean-up runs with a new period: what it removes cannot be brought back.

## The bot check

A deployment can ask a visitor's browser to prove it is not a script before a password sign-in and before a request for a mailed link, with Cloudflare Turnstile. It is off until both halves are set, and it is meant as a switch for a deployment under attack: it adds a third party that receives every such visitor's network address and browser details, so name it in the deployment's record of processing before turning it on.

1. Create a Turnstile widget in Cloudflare for the deployment's hosts, in managed mode. It gives a site key and a secret key.
2. Export the secret key as `TF_VAR_bot_check_secret` and apply the Supabase root. The auth service then refuses a sign-in or a mail request made to it with the publishable key and no token, and the functions receive `BOT_CHECK_SECRET`.
3. Set `PUBLIC_BOT_CHECK_SITE_KEY` to the site key in the frontend's environment values and deploy. The pages then take a token before each request, and the content security policy and the Contestant App's privacy page name Cloudflare.

**Check:** sign in with a password. When every sign-in is refused, read the functions' log: a wrong secret key and a fault at the provider are written there by the provider's error code, `invalid-input-secret` for a wrong key.

Do steps 2 and 3 close together: between them nobody signs in with a password. To turn the check off, unset both the same way. A sign-in with an invitation code, a bank sign-in and the confirm page of a mailed link ask no token.

## A lost second factor

**When:** an administrator has lost the device that holds their authenticator app, and cannot pass the Admin App's second-factor view.

The application has no recovery codes, and one administrator cannot reset another's factor. Confirm who is asking by a channel other than the mail that asks, then remove the account's factors in the Supabase dashboard's SQL editor:

```sql
DELETE FROM auth.mfa_factors
WHERE
  user_id = (
    SELECT
      id
    FROM
      auth.users
    WHERE
      email = '<the administrator''s address>'
  );
```

**Check:** the statement reports one deleted row. At the next sign-in the administrator is shown the set-up again. Their sessions made with the lost factor stay signed in until they end, so when the device may be in someone else's hands, also sign the account out everywhere: `DELETE FROM auth.sessions WHERE user_id = ...` with the same sub-select.

## Admin jobs and more than one task

**When:** before starting a long-running Admin App job, such as argument condensation or question info generation, or before a deploy while one runs.

An Admin App job's state, its progress, its messages and an abort request, is a row of the `admin_jobs` table, so any serving task answers a progress poll or an abort for it, however many tasks run. The job itself runs in the task that received the admin's request, which writes the row about once a second.

A job does not move between tasks. When the task running it stops, during a rollout, a scale-in or a crash, the job stops with it, and 30 seconds after its last write the Admin App shows it as failed; a new job of the same tool can then be started. To keep a long job from being cut short, start it with no deploy in progress and make none until it ends.

## Cost

**When:** when budgeting an instance, or checking a running one against the figures below.

The figures are staging's AWS stack of the frontend, in `eu-north-1`, at its floor of one task with 0.5 vCPU and 1 GB, recorded as they were read and not rounded further:

| Figure                                  | USD a month | Read                                                                   | What it counts                                                                                                                                                                                                           |
| --------------------------------------- | ----------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Priced inventory                        | 50.78       | 2026-11-14, 18:46Z, from the AWS price list                            | One task all month, the load balancer's hours and one LCU an hour, three public IPv4 addresses, 1 GB of logs, two alarms and 1 GB and 100 000 requests of CloudFront; the LCU, log and CloudFront lines are upper bounds |
| Measured, by the `Root=aws` cost tag    | 36.96       | 2026-11-18, 11:58Z, from Cost Explorer, over 2026-11-15 and 2026-11-16 | The two whole days the stack ran unchanged, scaled to a month: the load balancer, Fargate and the one public IPv4 address whose interface carries the tag                                                                |
| Measured, with the untagged public IPv4 | 44.26       | 2026-11-18, 11:58Z, the same read                                      | The tagged figure plus the load balancer's two public IPv4 addresses, whose interfaces AWS owns and does not tag, 7.30 a month                                                                                           |

The measured figures sit below the priced one by the inventory's upper-bound lines: idle staging used almost no LCUs and stayed within the free tiers for logs and CloudFront. A scale-out, an election-day floor or a rollout's overlap adds Fargate hours to every figure. None of them includes what lives outside the stack's root: the hosted zone and its queries, the image registry and the state bucket, and the hosted Supabase project, which Supabase bills under its own plan. See [Step 18 of the AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-18-the-cost) for the reads.
