# Contestant App launch

This page is the procedure for opening, running and closing the Contestant App of a deployment, written for any deployment's operator. It names the deployment's values by placeholders: `<deployment>` is the deployment's name, `<domain>` the address it serves, `deploy/<deployment>` the branch it deploys from and `<downstream repository>` the repository that holds its own roots. That repository's README names the concrete values. This page names the production Supabase project only by its root there, `infra/envs/<deployment>/supabase`: the project's ref, its keys and its address are kept in that repository and in the operator's shell, never here.

Each section below says when the procedure is used, gives its command and the result to expect, and names where it was carried out or which tests prove its effect. The commands run from a checkout of this repository, with the connection and the credentials each one needs in the operator's own shell. Scaling, restoring and tearing a deployment down are on [Operations](/developers-guide/deployment/operations).

## The settings command

**When:** every step below that opens, locks, re-opens or closes the Contestant App, or switches the maintenance page, and every read of the launch state.

The Contestant App's access is four values of the project's settings, held in the `settings` column of its row of `public.app_settings`. [`infra/scripts/contestant-access.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/scripts/contestant-access.sql) reads them, or sets one of them and reads the row back. It connects as `postgres` with the libpq variables `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE` and `PGPASSWORD`, through the session pooler or a direct connection, never through the transaction pooler on port 6543. `PUBLIC_PROJECT_ID` names the project. Without `CONTESTANT_ACCESS_SET` the command reads and writes nothing; with `CONTESTANT_ACCESS_SET=<key>=<value>` it sets that one key. No value is given with `-v` or in a connection URL.

```bash
# The read: writes nothing
PUBLIC_PROJECT_ID=<project id> psql -X -f infra/scripts/contestant-access.sql

# A set of one key
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=<key>=<value> \
  psql -X -f infra/scripts/contestant-access.sql
```

| Key                          | Setting it writes                                             | Values                                                                                    |
| ---------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `contestantApp`              | `access.contestantApp`                                        | `true`, the app is open; `false`, it is closed to every contestant                        |
| `contestantEditing`          | `access.contestantEditing`                                    | `open`, `nominationsLocked` or `locked`                                                   |
| `underMaintenance`           | `access.underMaintenance`                                     | `true`, the Voter and Contestant Apps show the maintenance page; `false`                  |
| `candidateRegistrationModes` | `contestantApp.servedEntityTypes.candidate.registrationModes` | a comma list of `identity_provider`, `email` and `code`, or nothing, which stores no mode |

Expected: the read prints `contestant_app`, `contestant_editing`, `under_maintenance` and `candidate_registration_modes`, each followed by `source=stored` for a value the row holds, `source=default` for the shipped default of a value it does not hold, or `source=invalid` for a stored value the database or the screens do not read; then `open_for_voters`. A set prints the four values twice, with the prefixes `before_` and `after_`, then `open_for_voters` and `changed=yes`, or `changed=no` when the value already was the stored one and nothing was written. For example, closing the app on a project as `infra/scripts/bootstrap.sql` leaves it:

```
before_contestant_app=true source=default
before_contestant_editing=open source=default
before_under_maintenance=false source=default
before_candidate_registration_modes=identity_provider source=stored
after_contestant_app=false source=stored
after_contestant_editing=open source=default
after_under_maintenance=false source=default
after_candidate_registration_modes=identity_provider source=stored
open_for_voters=false
changed=yes
```

The exit status is psql's: 0 when the values are printed and a set is stored and read back, 2 when the connection is refused or lost, and 3 for a finding, in an error whose message begins `contestant-access:`, with nothing written. A finding is an unknown key or value, a project without a settings row, a value read back other than the one asked for, or a new row that the database's own readers of the settings refuse. A row that already holds a value those readers refuse makes every set exit 3 until it is repaired; the read shows that value as `source=invalid`. The project id is never printed.

When a change reaches whom:

- Pages are not cached at the edge, and every document load reads the settings, so a new page load sees a change at once.
- The database enforces `contestantEditing` on the next write, whatever an open tab still shows: a locked write is refused at once. While `contestantApp` is `false` it also honours no entity invitation and registers nobody through the identity provider.
- A tab that is already open keeps the settings it loaded until its next reload.

Three more things the command does not change:

- The project's `open_for_voters` is not a setting. It is a column of the project's row of `public.projects`: while it is false, an anonymous visitor reads none of the project's content and only seven of its settings values, beside its published contact and [its branding](/developers-guide/configuration/app-customization#before-the-project-opens), and the Voter App shows its maintenance page. The command prints `open_for_voters` and does not write it.
- A project made by `infra/scripts/bootstrap.sql` holds no `access` member, so until the first write it serves an open Contestant App with editing `open`. Closing it is the first step [before launch](#before-launch).
- The Contestant App's notification, `notifications.contestantApp`, is optional and is not a key of the command, because its value is a translated object rather than a word. It is set on the Admin App's **Settings** page, under Notices, as [App settings § notifications](/publishers-guide/app-settings#notifications) describes.

The command is checked on an isolated database seeded by `bootstrap.sql` by [`infra/scripts/check-contestant-access.sh`](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/scripts/check-contestant-access.sh), which CI runs.

## Before launch

**When:** in the weeks before the Contestant App opens, once the deployment serves its production build and the production project is bootstrapped.

### Closing the Contestant App until launch day

**When:** first of all, as soon as the production project is bootstrapped. The operator runs it by hand with the production connection, outside any checking session, and the app stays closed until launch day.

```bash
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=contestantApp=false \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: exit 0, `after_contestant_app=false source=stored`, and `changed=yes`, or `changed=no` when the app was already closed. A new load of `https://<domain>/contestant` shows the maintenance page instead of the sign-in page.

### Checks on the production project

**When:** before launch day, after the closing step. Each check below reads and writes nothing; the settings command is used here in its read form only.

Checks 4 and 5 read the project's id from the shell, so it is exported once here for the whole section:

```bash
export PUBLIC_PROJECT_ID=<project id>
```

1. **The conformance probe**, run from a checkout of this repository at the commit the downstream deploy took, with `SUPABASE_ACCESS_TOKEN`, the production project's `SUPABASE_PUBLISHABLE_KEY` and its session-pooler connection in the `PG*` variables:

   ```bash
   node infra/scripts/probe-hosted.mjs \
     --root <downstream clone>/infra/envs/<deployment>/supabase
   ```

   Expected: a `PASS` line for every check and exit 0. The probe compares the project with the configuration, the functions and the migrations of the checkout it runs from, so a function or migration finding from a checkout at another version is version skew, not a defect: run it again from the right commit before reading it as one. See [Hosted Supabase settings § How to verify](/developers-guide/deployment/hosted-settings#how-to-verify).

   One check depends on the project's content rather than its configuration: `rows.read-whole` reads the project's nominations with the publishable key and needs more than 1000 of them, read whole. While the project is closed to voters it reads none, and while it holds 1000 or fewer it cannot show a read past the default page, so before launch that check fails and every other one passes. It is run again once the project is open to voters with its nominations imported.

2. **The identity callback refuses a wrong secret.** `PROJECT_URL` is the project's API address, from the downstream repository:

   ```bash
   curl -sS -X POST -H 'Content-Type: application/json' \
     -H "x-identity-callback-secret: wrong-$(openssl rand -hex 8)" \
     --data '{}' -w '\n%{http_code}\n' \
     "$PROJECT_URL/functions/v1/identity-callback"
   ```

   Expected: `{"result":"refused"}` and `401`. The function refuses a caller with a wrong secret before it reads the body, so nothing is written. `{"result":"configuration"}` with `500` instead means the function's `IDENTITY_CALLBACK_SERVER_SECRET` is not set on the project, a finding to fix through the deployment's Supabase root before launch.

3. **The deployment settings**, with the same connection:

   ```bash
   psql -X -f infra/scripts/check-deployment-settings.sql
   ```

   Expected: exit 0 and one line `access_caller_max=<n>`.

4. **The project's default locale:**

   ```bash
   psql -X -At <<'SQL'
   \set ON_ERROR_STOP on
   \getenv project_id PUBLIC_PROJECT_ID
   SELECT default_locale FROM public.projects
   WHERE id = $1::uuid \bind :project_id \g
   SQL
   ```

   Expected: the locale the project is to be served in at `/`, its default locale. Exit 3 with `invalid input syntax for type uuid` means the id is not exported in this shell; export it as at the head of this section.

5. **The app name's translation override:**

   ```bash
   psql -X -At <<'SQL'
   \set ON_ERROR_STOP on
   \getenv project_id PUBLIC_PROJECT_ID
   SELECT customization #> array['translationOverrides', 'dynamic.appName']
     IS NOT NULL
   FROM public.app_settings
   WHERE project_id = $1::uuid \bind :project_id \g
   SQL
   ```

   Expected: `t`. The key holds a dot, so the path is written as an array.

6. **The locale served at `/`:**

   ```bash
   curl -sL "https://<site>/" | grep -o '<html[^>]*>'
   ```

   Expected: `lang` and `data-default-locale` both the default locale check 4 printed, and `data-locales` the locales the project offers, in the order of `supportedLocales`. The server reads the project's locales at run time and serves the static default until its first read of the project succeeds, so repeat the request after 10 seconds before reading another locale as a finding. A mismatch that persists means the server cannot read the project, or its `default_locale` is not a locale of `supportedLocales`; fix it before launch.

7. **The launch state**, the settings command's read:

   ```bash
   PUBLIC_PROJECT_ID=<project id> psql -X -f infra/scripts/contestant-access.sql
   ```

   Expected: exit 0, `contestant_app=false source=stored` once the closing step has run, and the other four lines as the launch is planned. The five lines are recorded as the launch state.

On a deployment's production project, on 2026-12-11, the seven checks were made in read-only sessions, and nothing was written; check 6 then had an earlier form, which read the frontend's start-up log. A session through the session pooler is made read-only by its own first statement, `set default_transaction_read_only = on`, because the pooler does not pass `PGOPTIONS` on to the database.

### Checks made off production

**When:** in the same period, on staging or on a local stack, because on the production project they would write accounts, need a real person's bank identity or change its configuration.

- **A bank sign-in completes.** On staging, a bank sign-in reaches the Contestant App. On production it would need a real person's bank identity and would create an account. On staging, on 2026-12-11, a sign-in with a real person's bank identity completed and landed in the Contestant App: staging's identity provider accepts real identities, not only the provider's test identities.
- **The shared per-address sign-in budget.** Measured on staging on 2026-12-09 for the email sign-in, which the frontend server makes: in the candidate load test, every candidate's password sign-in counted against the address of the one frontend task, and the refusals were the auth service's `Request rate limit reached`, so the email sign-in spends one budget per frontend task address. Not measured for the code sign-in, which reaches the auth service from the address of the `account-access` function, the edge runtime's. On staging, on 2026-12-11, the authentication page's two-client check was not run for either sign-in. The check is made on staging, not on production, because it writes test accounts and drives the auth service into its rate limit. `rate_limit_token_refresh` is sized by the rule of [Hosted Supabase settings § The settings](/developers-guide/deployment/hosted-settings#the-settings), which assumes one budget per server address, and the code sign-in's budget is treated as shared until it is measured. The check and its two remedies are under [Known residuals](/developers-guide/backend/authentication#known-residuals) of the authentication page.
- **The identity callback's secret unset on the function's side.** With the function's secret unset, a POST that carries the header is answered `500 {"result":"configuration"}`, and the function's log names `IDENTITY_CALLBACK_SERVER_SECRET`. [`serverCredential.test.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/identity-callback/serverCredential.test.ts) pins that a missing secret raises the configuration error naming the variable, which the function answers as `configuration`. It was not observed on the local stack: on 2026-12-08 its edge runtime carried the secret and answered a wrong header `401 {"result":"refused"}`.
- **The secret unset on the frontend's side** cannot be reached: while an identity provider is configured, the frontend server refuses to start without `IDENTITY_CALLBACK_SERVER_SECRET` ([`requiredEnv.test.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/startup/requiredEnv.test.ts)), so a task without it never starts and the circuit breaker rolls the release back, as [Incident: rolling back](#incident-rolling-back) describes.

## Opening the Contestant App

**When:** launch day, when candidates may register and answer.

```bash
export PUBLIC_PROJECT_ID=<project id>
CONTESTANT_ACCESS_SET=candidateRegistrationModes=identity_provider \
  psql -X -f infra/scripts/contestant-access.sql
CONTESTANT_ACCESS_SET=contestantEditing=open \
  psql -X -f infra/scripts/contestant-access.sql
CONTESTANT_ACCESS_SET=contestantApp=true \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: each run exits 0, and the three runs print `after_candidate_registration_modes=identity_provider source=stored`, `after_contestant_editing=open source=stored` and `after_contestant_app=true source=stored`. The app opens last, so it opens with its registration and editing already as launched. A new load of `https://<domain>/contestant` shows the sign-in page, with registration through the identity provider. The effect of `contestantApp` is proven by [`perm-access-disable.spec.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/tests/specs/perm/perm-access-disable.spec.ts), and the sign-in and registration pages a candidate is offered while the project is still closed to voters by [`perm-closed-project.spec.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/tests/specs/perm/perm-closed-project.spec.ts).

## Locking contestant editing

**When:** the candidates' editing period ends. When nominations are to be frozen before the answers, lock the nominations first and everything else later.

```bash
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=contestantEditing=nominationsLocked \
  psql -X -f infra/scripts/contestant-access.sql
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=contestantEditing=locked \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: `after_contestant_editing=nominationsLocked source=stored`, then `after_contestant_editing=locked source=stored`. The database enforces both on the next write. Under `nominationsLocked` candidates can no longer add, change or remove their own nominations, and still edit their answers and profile. Under `locked` they can change nothing of their own, neither answers, profile, images nor nominations, and nobody can register. Administrators still edit for them by acting as them, which [`act-as-locks.spec.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/tests/specs/perm/perm-candidate-editing/act-as-locks.spec.ts) proves under each lock, together with the candidate's own session staying locked out.

## Re-opening

**When:** contestant editing was locked and candidates must edit again, for instance after a deadline is extended.

```bash
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=contestantEditing=open \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: `after_contestant_editing=open source=stored`. The next write of a candidate is accepted; an open tab shows the editable pages on its next reload.

## Closing the Contestant App

**When:** the candidate period is over and the app is no longer to be served to contestants.

```bash
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=contestantApp=false \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: `after_contestant_app=false source=stored`. The Contestant App shows the maintenance page to every contestant, and the database honours no entity invitation and registers nobody through the identity provider. It does not refuse a signed-in candidate's write by itself, so lock editing first (`contestantEditing=locked`, [Locking contestant editing](#locking-contestant-editing)) when the answers are final. The Voter App and the Admin App are not affected, and administrators can still act as a contestant.

## Incident: the maintenance page

**When:** the service must be taken out of use for a while, for instance during a fault or a repair.

```bash
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=underMaintenance=true \
  psql -X -f infra/scripts/contestant-access.sql
# when the incident is over
PUBLIC_PROJECT_ID=<project id> CONTESTANT_ACCESS_SET=underMaintenance=false \
  psql -X -f infra/scripts/contestant-access.sql
```

Expected: `after_under_maintenance=true source=stored`, and a new page load of the Voter App and the Contestant App shows the maintenance page; then `after_under_maintenance=false source=stored`, and the apps are served again. The Admin App and the confirm page of mailed links stay open, and the Admin App's **Settings** page, under Access and registration, switches the same setting on and off. [`perm-access-disable.spec.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/tests/specs/perm/perm-access-disable.spec.ts) proves that both the Voter App and the Contestant App show it.

On staging, on 2026-12-11, `underMaintenance=true` was set with the command, and the server-rendered pages of `/en` and of the Contestant App's sign-in page both carried the setting, while `/api/health` answered 200 before, during and after. After `underMaintenance=false` neither page carried it. The pages were read for the setting embedded in them, not for their title, which the server renders without the maintenance suffix. Staging was open to voters, so the limit for a project closed to voters, below, was not exercised there.

Its limits:

- It needs the frontend and the database to answer, because the page is drawn from the settings the frontend reads.
- An anonymous visitor of a project closed to voters reads only seven settings values, and `underMaintenance` is not one of them, so the Contestant App's sign-in and registration pages do not show the maintenance page while `open_for_voters` is false. During candidate registration, set `contestantEditing=locked` beside it as well, which the database enforces on every contestant write at once, and back to `open` afterwards.
- It hides the interface and refuses no write. When writes must stop, lock editing too.
- When the frontend itself is down, the page cannot be drawn. The ECS circuit breaker keeps the old task serving while a release fails to start, and when no task answers, the CDN passes its own error answer through.
- The page does not reload itself when maintenance ends, so support asks visitors to reload.

## Incident: rolling back

**When:** a release misbehaves in production.

There are three layers, and nothing in them is built for this page:

1. **A release whose tasks fail to start** is rolled back by the ECS deployment circuit breaker without anyone acting, and the old task serves meanwhile. It was rehearsed on staging; see [Operations § Rollback](/developers-guide/deployment/operations#rollback).
2. **A release that starts but misbehaves** is returned to the image of the last good commit by a hand plan and apply of the deployment's AWS root with that image's digest. It changes the task definition's image and nothing else, so it reverts the frontend only. It is made from a clone of `<downstream repository>`, with a shell signed in to the AWS account, and never while a deploy run waits or runs, because a saved plan is refused once the state changes under it. The registry keeps the newest 50 images (`max_images`), so the image must still be among them.
3. **Functions and migrations go forward only.** A fixing or reverting commit is pushed to `deploy/<deployment>` and goes through the gated pipeline. The deploy branch is never force-pushed.

The second layer, step by step, in three blocks pasted into one shell.

Block 1 reads the running digest and the earlier image's digest. It changes nothing:

```bash
# No deploy run may wait or run: none of these may be queued, waiting, pending or in progress
gh run list --repo <downstream repository> --workflow deploy.yml --limit 5

T=infra/envs/<deployment>/aws
CLUSTER=$(terraform -chdir="$T" output -raw cluster_name)    # openvaa-<deployment>
SERVICE=$(terraform -chdir="$T" output -raw service_name)    # openvaa-<deployment>-frontend

# Record the digest that runs now, for the restore. The block tests the status
# of the read itself, taken on the next line, never through a pipe. Without a
# recorded digest R stays empty, and blocks 2 and 3 refuse
R=
infra/scripts/running-image-digest.sh --cluster "$CLUSTER" \
  --service "$SERVICE" > ~/running-image.txt
s=$?
echo "status=$s"
if [ "$s" -eq 0 ]; then
  R=$(sed -n 's/^running_image_digest=//p' ~/running-image.txt)
  echo "R=$R"
else
  echo "STOP: no running digest was recorded; blocks 2 and 3 will refuse"
  cat ~/running-image.txt
fi

# The earlier image's digest, by its tag, the full commit id
P=$(aws ecr describe-images --repository-name <repository> \
  --image-ids imageTag=<last good commit> \
  --query 'imageDetails[0].imageDigest' --output text)
echo "P=$P"
```

Block 2 makes the plan only, and only with both digests read:

```bash
# Plan only: this block changes nothing. Read the plan before pasting block 3
rm -f "$T/tfplan"
case "$R" in
  sha256:*)
    case "$P" in
      sha256:*)
        terraform -chdir="$T" plan -input=false -var "image_digest=$P" -out=tfplan
        ;;
      *)
        echo "STOP: no digest of the earlier image (P); no plan was made"
        ;;
    esac
    ;;
  *)
    echo "STOP: no recorded running digest (R); no plan was made"
    ;;
esac
```

Block 3 applies the saved plan, waits for the service and reads its health:

```bash
# Paste only after the plan of block 2 showed exactly the two changes named below.
# The block itself tests only that R is recorded and that a saved plan exists
case "$R" in
  sha256:*)
    if [ -s "$T/tfplan" ]; then
      terraform -chdir="$T" apply -input=false tfplan
      aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
      curl -sS https://<domain>/api/health
    else
      echo "STOP: no saved plan from block 2; nothing was applied"
    fi
    ;;
  *)
    echo "STOP: no recorded running digest (R); nothing was applied"
    ;;
esac
```

`<repository>` is the last part of `registry_url` in the root's `terraform.tfvars`. Expected after block 1: it prints `status=0`, `R=sha256:…` and `P=sha256:…`, `R` and `P` differ, and `~/running-image.txt` holds the `running_task_definition=` and `running_image_digest=` lines. Any other status prints a line beginning `STOP:` and leaves `R` empty, and blocks 2 and 3 then refuse, because the restore would have no recorded digest. `~/running-image.txt` is kept as the written record of `R` until the restore is made. Expected after block 2: the plan's changes are exactly the replacement of `module.frontend.aws_ecs_task_definition.app` and the update of `module.frontend.aws_ecs_service.app`. Any other plan ends the rollback there, and block 3 is not pasted; this stop is the operator's reading of the plan, not a test the blocks make. Expected after block 3: the service is stable and `/api/health` answers `{"status":"ok","build":"<last good commit>"}`. To restore the recorded release, set `P=$R` in the same shell and paste blocks 2 and 3 again, reading the plan between them. Block 1 is not pasted again before the restore, because it would write the rolled-back digest over the record in `~/running-image.txt`. The Terraform state names `P` until the next deploy, whose push to `deploy/<deployment>` builds and applies a fresh digest, so nothing is left drifting. The hand-plan form is the one of [§ How a hand plan names the image](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#how-a-hand-plan-names-the-image) of the infrastructure README, and the rule against an apply beside a run is in its [§ Recovery](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/README.md#recovery).

On staging, on 2026-12-11, the second layer was rehearsed with the newest image in the registry other than the running one. The plan made exactly the two expected changes, and 182 seconds after the apply began the service was stable and `/api/health` served the earlier build; a request loop through the public name counted 189 requests over the change, none answered other than 2xx. The restore with the recorded digest served the running build again, with 131 requests and none other than 2xx, and a plan with that digest afterwards showed no changes. On an Apple silicon workstation the hand plans need a native arm64 `terraform`: there, an Intel build did not start the AWS provider within terraform's 60-second plugin start limit.

## Incident: errors and support

**When:** candidates report problems, or errors appear in the logs.

- **Accounts and contestants.** The Admin App's contestant list, `/admin/contestants`, finds a candidate by name, address or external id, and the contestant page fixes the account: it changes an address, mails or copies a sign-in link, and invites a new address. See [Admin app § Contestants](/developers-guide/admin-app#contestants).
- **Editing for a candidate.** The contestant page's **Open in Contestant App** acts as the candidate, and the administrator edits the profile, the answers and the nominations, also while editing is locked. See [Admin app § Acting as a contestant](/developers-guide/admin-app#acting-as-a-contestant).
- **What waits for an administrator.** The pending-tasks queue, `/admin/pending-tasks`, lists what waits for review, oldest first. See [Admin app § Pending tasks](/developers-guide/admin-app#pending-tasks).
- **Support requests.** The Support page, `/admin/support`, lists the support requests candidates, voters and administrators filed from the apps, oldest first, with their messages, reply addresses and the details the form sent; an administrator who switches on "Email me about new requests" there is mailed about each new one. See [Admin app § Support](/developers-guide/admin-app#support).
- **Errors in the browser.** The client error records are read with the Logs Insights query of [Operations § Client errors](/developers-guide/deployment/operations#reading-them), on the deployment's log group `/openvaa/<deployment>/frontend`. Where the deployment forwards to PostHog, the records of visitors whose usage events may be sent (see [Operations § PostHog](/developers-guide/deployment/operations#posthog)) are also `$exception` events, counted for one build with:

  ```bash
  POSTHOG_PERSONAL_API_KEY=... infra/scripts/posthog-read.sh --project <digits> \
    --mode exception-count --build <build> --since <utc> --until <utc>
  ```

  Expected: one line `ph_exception_events=<n>`.

  The check posts one client error record to `/api/client-error` with same-origin headers, no `Sec-GPC` header and `"forward": true` in its JSON body, then finds it in the log group with the Operations query and counts it with the command above for that record's build over the hour from the post. A record without `"forward": true` is written to the log but not counted in PostHog.

  On staging, on 2026-12-11, one client error record posted to `/api/client-error` with same-origin headers was answered 204 and found once in the log group with the Operations query, grouped under the Voter App, on the first poll.

- **A known peak**, such as the opening day, is handled by raising the service's floor beforehand, as [Operations § Election-day scaling](/developers-guide/deployment/operations#election-day-scaling) describes.

## Capacity

**When:** before launch, to size the service for the opening day.

The candidate load test measures how many candidates a minute can sign in, fill their profile and answer their questions while the stack stays within its thresholds:

```bash
infra/scripts/load-check/candidate-load-check.sh
```

Its arguments, accounts and thresholds are described in [§ The candidate load test](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/scripts/load-check/README.md#the-candidate-load-test) of the load check's README.

On staging, on 2026-12-09, the candidate load test signed candidates in at 5, 10, 25, 50 and 75 a minute, in five-minute steps, against build `953763b55`, with Auth's `rate_limit_token_refresh` at 600 per 5 minutes. Every step met its thresholds, and no sign-in was refused at any step. Staging served at least **75 sign-in sessions a minute**. Each session signed in with a password to an account that had signed in before, made 20 question moves 15 s apart and three autosave writes. This is **a lower bound, not a maximum**: 75 a minute was the highest step run, and no limit was reached, so no bound was named. At that step the service's CPU peaked at 70.74 %, above the autoscaling target of 60, and the service ran 2 tasks at the end of the run, the ceiling of staging.

The figure was measured against an assumed peak of **50 sign-ins a minute**: 5,000 candidates, 20 % of them signing in during the first hour, and the peak minute three times that hour's mean. The peak was met. The figure holds for those assumptions and that token limit: a deployment with more candidates, or a first hour that draws a larger share of them, sizes its own `rate_limit_token_refresh` by the rule of [Hosted Supabase settings § The settings](/developers-guide/deployment/hosted-settings#the-settings) and raises its floor for the opening day as [Operations § Election-day scaling](/developers-guide/deployment/operations#election-day-scaling) describes.

## What this procedure does not cover

**When:** read this before relying on the page during an incident.

- A static page served by the CDN while the frontend is down. Until one exists, visitors then see the CDN's own error answer.
- An automatic rollback when a deploy's smoke run fails. A release that starts but fails its checks is rolled back by hand, as [Incident: rolling back](#incident-rolling-back) describes.
- A measured answer to whether the auth service counts the code sign-in, which the `account-access` function makes, per client or once for the whole deployment. The email sign-in's recorded answer is under [Checks made off production](#checks-made-off-production). Until the code sign-in is measured, its budget is treated as shared.
