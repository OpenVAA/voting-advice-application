# Phase 210: Launch Runbook - Research

**Researched:** 2026-12-08
**Domain:** Operator procedure for the Contestant App launch of `nuorten-2027`: the access settings in `public.app_settings`, the ECS/Terraform rollback by image digest, the client-error arrival in CloudWatch and PostHog, the docs site, and one attended sitting script
**Confidence:** HIGH for the code facts (read or measured this session); MEDIUM for the hosted behaviour the sitting is there to observe (PostHog ingestion of `$exception`, the production project's reachability with the operator's token); LOW for nothing the plans depend on unconditionally

## Summary

Nothing in this phase changes the served application. The agent work is four small artefacts: a psql settings command under `infra/scripts/`, a fifth mode of `infra/scripts/posthog-read.sh`, one docs page with its navigation entry, and a sitting script with its self-test and guide in the phase's `evidence/`. Each has an established model in the tree: `grant-project-admin.sql` and `check-deployment-settings.sql` (the psql form, exit 3 for a finding), `check-bootstrap.sh` (an isolated Postgres instance for a script that writes a deployment's database), `posthog-read.sh`'s own self-test stand-in, `developers-guide/deployment/operations/+page.md` (the docs form), and `207-session-1.sh` with the 189.1.2 self-test library (the sitting form).

Four findings change what the plans must say:

1. **The naive settings write silently does nothing on the production-shaped row.** `bootstrap.sql` writes `settings` with a `contestantApp` member only, no `access` member (the local default project `…0001` has none either, read this session). PostgreSQL's `jsonb_set` returns the target unchanged when a parent on the path is missing: measured locally, `jsonb_set('{"contestantApp":{}}', '{access,contestantApp}', 'false')` → `{"contestantApp": {}}`. The command must build the parent (`jsonb_set(settings, '{access}', <access-or-{}> || jsonb_build_object(key, value))`) and then read the value back and compare it, so that a write that changed nothing fails.
2. **The maintenance page does not reach anonymous visitors of a project closed to voters.** For a caller who can read no settings row (anon on a closed project), `_getAppSettings` honours four stored values only, and `access.underMaintenance` is not one of them: "`access.underMaintenance`, `contestantApp.questions` and every other stored setting stay at their shipped defaults on the sign-in pages of a closed project" (`supabaseDataProvider.ts:111`). During candidate registration `nuorten-2027` will presumably be closed to voters, so D-92's maintenance page would show to signed-in candidates and admins but **not** on the Contestant App's login and registration pages. The runbook must say so. The rehearsal must read `projects.open_for_voters` of staging's project first: if staging is open, the rehearsal does not exercise the production case. **Operator decision** (Open Question 1).
3. **The todo's check 3 can no longer be observed as written.** With an identity provider configured, the server refuses to start without `IDENTITY_CALLBACK_SERVER_SECRET` (`hooks.server.ts:184-185` throws on `missingRequiredEnv`, and `requiredEnv.ts` lists the secret when a provider is set). So "a bank sign-in ends on the identity provider's error screen with `configuration_error`" is unreachable: the task fails to start and the circuit breaker rolls it back. Check 2 (function secret unset → `500 configuration`) cannot be made on staging through Terraform without removing `identity_provider` as a whole, because the variable is required while the provider is set. Recommend checks 2 and 3 be closed with the code facts plus one local falsification run (Open Question 2).
4. **The client error can be found in both sinks by one marker the poster controls.** The wire report's `build` field (the client build id, `BUILD_PATTERN = /^[A-Za-z0-9._-]{1,64}$/`) is written as `attributes.clientBuild` in the log line and as the top-level PostHog property `clientBuild` (`toPostHogBatchItem` spreads `event.attributes` into `properties`). A probe posts `build: "probe-210-<nonce>"`. The CloudWatch query filters `attributes.clientBuild`, and the new `exception-count` mode filters `event = '$exception' AND properties.clientBuild = '<probe>'`. Neither filter has to go inside `$exception_list`.

**Primary recommendation.** Plan four agent plans and one checkpoint plan, as D-100 says:
- a settings command proven on an isolated instance seeded by `bootstrap.sql`, red first against the naive `jsonb_set` mutant;
- the `exception-count` mode, red first in its vitest;
- the docs page, committed with only its own hunk of `navigation.config.ts` (built in a scratch worktree, staged with `git apply --cached`);
- `210-session.sh`, copied from 207's helpers rather than factored, because 207-09 is about to run that file.

No Playwright project is touched. The phase closes with one full run judged against the last full run on record (today `206-full`, 1018/1018) with summed deltas of 0.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Opening, locking, re-opening, closing the Contestant App | Database / Storage (`public.app_settings.settings`, enforced by `private.project_contestant_editing`, `private.project_contestant_app_closed`, `storage_path_can`) | Frontend server (renders the gate from the merged settings) | The database is the authority; the app only reads the same key to say so |
| The settings change itself | Operator shell → psql as `postgres` through the session pooler | — | App settings are project data, not hosted settings; `infra/modules/supabase` is the writer of hosted settings only |
| Maintenance page | Frontend (root `+layout.svelte` renders `MaintenancePage`) | Database (the stored flag; RLS decides who reads it) | UI-only switch; no write is refused by it |
| Rollback of the frontend | Terraform AWS root (`image_digest` → task definition) + ECS | ECR (the image must still exist) | The digest is the only per-release input of the task definition |
| Rollback of functions and migrations | The deploy pipeline (`deploy/<key>` push) | — | Forward only (infra/README § Recovery) |
| Client error record | Frontend server (`/api/client-error` → stderr → CloudWatch) | PostHog (`$exception`, only with `ANALYTICS_PROVIDER=posthog`) | The server log is the complete record |
| Pre-launch auth checks | Hosted Supabase (Management API, project API, catalog) read by `probe-hosted.mjs` | Operator shell (curl, psql, Logs Insights) | Read-only on production |
| Runbook | Docs site (`apps/docs`) | `infra/` READMEs (linked, unchanged) | D-90 |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

The operator is away overnight (2026-12-08) and asked for planning to run without a discussion. The decisions below are the agent's conservative, easily reversible defaults, each with its alternatives. The operator may overrule any of them before execution. The planner may refine them within their intent.

#### The runbook
- **D-90: where it lives and who reads it.** One new page of the docs site, `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md`, in English, for the deployment's operator, written in the form of `developers-guide/deployment/operations/+page.md` (when, the command, the result to expect, a link to the measured step). The Operations page and `publishers-guide/after-publishing-the-vaa/user-support` link to it. Overrulable.
  - Alternatives: a repository markdown beside the staging runbooks (`infra/envs/staging/aws/README.md` style); both (a docs summary and an `infra/` procedure); a Finnish version for the instance's support staff (deferred).
  - It names the deployment `nuorten-2027`, its domain and its branch `deploy/nuorten-2027`, which upstream already holds in `infra/bootstrap/deployments.auto.tfvars.json`. It names the production project only by its root in the downstream repository, `infra/envs/nuorten-2027/supabase` of `OpenVAA/deploy-nuortenvaalikone`; no project ref, key or address is written upstream (ROADMAP § Contact with other workstreams).
  - The docs navigation is regenerated with `yarn workspace @openvaa/docs generate:navigation`. `apps/docs/src/lib/navigation.config.ts` has unrelated uncommitted changes in the tree today: an executor stages only its own hunk, or regenerates on a clean file, and never commits those changes.
- **D-91: opening, locking and re-opening are app settings, changed by one named command.** The settings are already on the tree (`packages/app-shared/src/settings/dynamicSettings.type.ts`, `contestantAppSettings.ts`), stored in `public.app_settings.settings` of the project:
  - open: `access.contestantApp = true`, `access.contestantEditing = 'open'`, `contestantApp.servedEntityTypes.candidate.registrationModes = ['identity_provider']`, optionally `notifications.contestantApp`;
  - lock answers: `access.contestantEditing = 'locked'` (or `'nominationsLocked'` first, if the operator wants nominations frozen before answers); the database enforces it from the same key (`private.project_contestant_editing`, `apps/supabase/supabase/schema/302-rls.sql`, `400-storage.sql`), and no one can register while it is `locked`;
  - re-open: `access.contestantEditing = 'open'`;
  - close the app: `access.contestantApp = false`.

  The command is a new psql script under `infra/scripts/` that sets one key of one project's settings and prints the value before and after, run as `postgres` through the session pooler exactly as `infra/scripts/check-deployment-settings.sql` is; a `--check` (read-only) form prints the current values. It refuses a key or value outside this list. Overrulable.
  - Alternatives: Supabase Studio's table editor alone (the publishers' guide's present advice, `publishers-guide/app-settings/+page.md` line 17, but it names no command, which SC1 asks for); a data import of `app_settings` (replaces the whole row); an Admin App settings toggle (the settings editor is a Future Requirement).
  - The effects are already proven by E2E: `tests/tests/specs/perm/perm-access-disable.spec.ts`, `perm-closed-project.spec.ts` and `perm-candidate-editing/act-as-locks.spec.ts`. The runbook cites them; the script gets unit or pgTAP-level tests against the local stack, each seen failing first.
- **D-92: the maintenance page is the existing `access.underMaintenance` setting.** `apps/frontend/src/routes/+layout.svelte` renders `MaintenancePage` for every app, the Admin App included, while it is `true`, so it is switched off with the D-91 command, not from the Admin App. No new mechanism is built. Overrulable.
  - Its limit is written in the runbook: it needs the frontend and the database to answer. When the frontend itself is down, the ECS circuit breaker keeps the old task serving (D-94), and CloudFront passes its own error answer through uncached (`infra/modules/frontend-service/edge.tf`, `custom_error_response` with no page).
  - Alternative: an edge-level static page (a CloudFront custom error response served from an S3 origin), an upstream Terraform change with a staging apply. Deferred.
- **D-93: the maintenance page's poll-and-reload todo is not folded.** `2026-11-28-maintenance-page-poll-and-reload.md` (GitHub #505) stays pending; the runbook tells visitors' support to reload. Alternative: fold it (a frontend change with its own E2E and axe scan). Overrulable.

#### Incident and rollback
- **D-94: rollback, in three layers, with nothing new built.**
  1. A release whose tasks fail to start: the circuit breaker rolls back by itself (`infra/modules/frontend-service/service.tf`, `rollback = true`), rehearsed on staging 2026-11-13 (`infra/envs/staging/aws/README.md` Step 10, Operations § Rollback).
  2. A release that starts but misbehaves: a hand plan and apply of the deployment's AWS root with the image digest of the last good commit (the registry tags images by commit id; the hand-plan pattern of `infra/README.md` § How a hand plan names the image and `infra/scripts/running-image-digest.sh`). This returns the task definition to the previous image and changes nothing else. It reverts the frontend only, and only within the registry's `max_images` window (`infra/modules/registry/README.md`). It is never made while a deploy run waits or runs (`infra/README.md` § Recovery).
  3. Functions and migrations go forward only: a fixing (or reverting) commit pushed to `deploy/<key>` through the gated pipeline, never a force-push of the deploy branch.

  Overrulable. Alternatives: a revert commit through the pipeline as the only route (slower: a fresh build, the reviewer gates and the smoke run); building FUT-10, the automatic rollback on a failed smoke run (deployment workstream, deferred there); a CloudFront switch (there is no second origin to switch to).
- **D-95: the incident section's support steps use the Admin App tools of Phases 208, 208.1 and 209**: the contestant list and account fixes (`/admin/contestants`), act-as editing (208.1), and the Pending tasks queue (`/admin/pending-tasks`). Errors are read with the Logs Insights query of Operations § Client errors and, where the deployment forwards to PostHog, as `$exception` events (D-98). Scaling for a known peak links to Operations § Election-day scaling.

#### The load limits (Phase 207)
- **D-96: the runbook's capacity section cites `phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md` as its source.** 207-09 has not run yet. The agent plans write the section with the command (`infra/scripts/load-check/candidate-load-check.sh`, `infra/scripts/load-check/README.md` § The candidate load test) and a marked fill-in for the figure, its bound, its date, its build and the D-83 peak assumptions. The closing plan fills it from the evidence file (or from session 2's, if LOAD-06 needs one), and the approval (SC4) is not asked while the marker is in the page. Overrulable.
  - Alternatives: hold Phase 210's planning until 207 closes; leave the figure out and link the evidence only.

#### Pre-launch checks on the production project
- **D-97: on the production project, read-only checks only.** In the session, against the production project:
  - the conformance probe, `node infra/scripts/probe-hosted.mjs --root <downstream clone>/infra/envs/nuorten-2027/supabase` (OTP length, the keyless `401 refused` of `identity-callback`, the auth switches, the key state of Phase 196's DISC-4);
  - the todo's check 1: a POST to `identity-callback` with a wrong `x-identity-callback-secret` answers `401 {"result":"refused"}` (no write);
  - `infra/scripts/check-deployment-settings.sql` (read);
  - the carried reads: `projects.default_locale = 'fi'` (Phase 202), the `dynamic.appName` translation override present (Phase 203), and no `but this build's base locale is` line in the server log (STATE.md § Carried to later phases);
  - the D-91 `--check` read of the access settings, as the launch state.

  Run on staging in the same session, not on production: the todo's checks 2 and 3 (the secret unset on either side, a configuration change), check 4 (a bank sign-in completes; staging uses Idura's test environment, production would need a real person's bank identity and creates an account), and the shared per-address sign-in budget (it writes test accounts and drives the auth service into its rate limit). The probe's settings rows show that staging and production share the settings `infra/modules/supabase` writes. Overrulable.
  - Alternative: run checks 2–4 and the budget on the production project while it is not yet live, as the todo allows for checks 2 and 3.
  - Closing: the todo moves to `completed/` with the dated results, and the authentication page's § Known residuals (`apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md`) is updated with the budget result, as the todo asks. A shared budget is recorded, and its remedy (a trusted forwarded-address header, or a higher rate limit through Terraform) is a gap round if the operator wants it before launch, not part of this phase.

#### The operator session
- **D-98: the staging rehearsal (SC2), in one sitting, in this order:**
  1. the maintenance page: `access.underMaintenance` set `true` with the D-91 command, the page read over HTTPS, set back to `false` and the app read again;
  2. the rollback: the running digest recorded, a hand apply of the previous good commit's digest, `/api/health` serving the previous build, then a hand apply of the recorded digest back, `/api/health` serving it again;
  3. a client error: one well-formed record posted to staging's `/api/client-error` with same-origin headers (`apps/frontend/src/routes/api/client-error/+server.ts`), read back in CloudWatch with the Operations query (`aws logs start-query`), and in PostHog with a new `exception-count` mode of `infra/scripts/posthog-read.sh`, which today has four modes and none for `$exception` (staging sets `ANALYTICS_PROVIDER = "posthog"` in `infra/envs/staging/aws/terraform.tfvars`);
  4. the staging-only auth checks of D-97.

  Overrulable. Alternatives: raise the error in a real browser by hand; leave PostHog to a manual read in its UI.
- **D-99: one sitting script, `evidence/210-session.sh`, with a self-test, in the form of `phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh`:** numbered steps each marked "Reads only" or "WRITES (after y)", every gate a `GATE_FAIL … ` line with exit 3, `--from <step>` to resume, `--record <file outside the repo>`, and an exit trap that puts staging back (`underMaintenance` false, the recorded digest) on any exit. `--secrets-file` gives the staging steps an unattended mode from `~/.config/openvaa/staging-sitting.env`: names taken one by one, the file parsed and never sourced, no value printed. Overrulable.
  - The production steps are read-only, attended only, and take their credentials from the operator's shell, never from the staging secrets file; the script refuses them under `--secrets-file`.
  - The approval (SC4) is not a script step. The operator states it, and the closing plan records it, with its date, in `evidence/210-session.md`.
  - Alternatives: two scripts (staging, production); production steps unattended from a second secrets file.
- **D-100: plan order.**
  1. Agent plans: the settings command and its tests; the `posthog-read.sh` mode and its tests; the runbook page and its navigation; the session script, its self-test and a guide.
  2. One checkpoint plan (`autonomous: false`) for the session, which records `evidence/210-session.md`, fills the D-96 section, closes the todo and records the approval.
  3. The phase's full-suite run, judged against the last full run on record (`206-full`, 1018/1018) with the summed deltas. A plan that changes a project's spec or fixture makes that project's targeted run first.

### Claude's Discretion

- Script and file names, the page's headings, how the settings command is split (one script with a key argument, or one per action), and how plans are split within the order above.

### Deferred Ideas (OUT OF SCOPE)

- An edge-level static maintenance page served by CloudFront when the frontend is down (D-92).
- The maintenance page's poll-and-reload, `2026-11-28-maintenance-page-poll-and-reload.md` (D-93).
- FUT-10, the automatic rollback on a failed smoke run (deployment workstream).
- A Finnish version of the runbook for the instance's support staff.
- An Admin App toggle for the access settings (part of the settings editor, a Future Requirement).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPS-04 | An operator runbook covers opening the Contestant App, locking answers, re-opening, an incident (rollback, maintenance page) and the pre-launch checks on the production project (`2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`) | § The access settings (paths, storage, the safe write, pickup); § Rollback mechanics; § The client error read; § Pre-launch checks on the production project; § The runbook page; § The sitting script. SC2–SC4 are operator checkpoints |
| OPS-03 (arrival only) | Client-side runtime errors reach the server's log … (Phase 204's deferred arrival check) | § The client error read: the probe body, the Logs Insights query, the `exception-count` mode |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E Hard Rule.** No task completes while any E2E test fails. "Did not run" counts as a failure. A void run (exit 8, `VOID-host-suspend.txt`) is no evidence; re-run it under a new `--run-dir`. There are no flaky exemptions.
- **Targeted runs inside a phase, one full run at its end** (operator ruling 2026-11-09). A plan whose change serves no route and no spec makes no targeted run. The phase's final plan, or its verification, makes one full run, judged against the last full run on record with the summed deltas.
- **Hosted settings** are written only by `infra/modules/supabase` through Terraform. App settings in `public.app_settings` are project data and are not hosted settings (CONTEXT § Established Patterns).
- **Secrets.** A secret arrives as an environment variable of one shell and is written to no file. No plan file, state file or raw plan/apply log is pasted. An exit status is read on the line after its command, never through a pipe. Never read `~/.config/openvaa/*` or any `.env` (this brief; memory "No workaround of secret guard").
- **No force-push of a deploy branch** (207-08-C). No hand apply of an AWS root while a deploy run waits or runs (infra/README § Recovery).
- **Comment hygiene** applies to everything added under `infra/` and `apps/`: no historical narrative, no `.planning/` paths, plan numbers or `D-NN` ids, only "see phase N". `.planning/` (the sitting script, self-test, guide) is exempt.
- **TypeScript strictly** for any `*.test.ts`; **WCAG 2.1 AA** and localisation do not arise (no UI change).
- **Code review checklist** `.agents/code-review-checklist.md`; **Skill routing:** `database` for anything touching `app_settings` semantics.
- **Docs.** A new docs page needs its navigation entry; `apps/docs/scripts/validate-links.ts --check` covers `nav-route`, anchors, `github-path` and inbound links.
- **Unattended sittings** read secrets only through `--secrets-file` (parsed, never sourced, no value printed). Production steps are attended only (D-99).

## Standard Stack

No package is added. Everything the phase needs is on the tree or on the operator's workstation.

### Core
| Tool | Version (this machine) | Purpose | Why Standard |
|------|---------|---------|--------------|
| psql | 17.6 (Homebrew) [VERIFIED: `psql --version`] | The settings command; production reads | Every `infra/scripts/*.sql` is run as `psql -X -f` |
| PostgreSQL (local stack and isolated instances) | 17.12 [VERIFIED: `select version()` on `supabase_db_openvaa-local`] | The check of the settings command | Migrations target PG17 (memory: nothing deployed, PG17 floor) |
| Terraform | 1.17.2 [VERIFIED: `terraform version`] | The digest rollback and restore | Pinned for every root (207 step 0 checks it) |
| AWS CLI | 2.34.7 [VERIFIED] | ECS, ECR, Logs Insights | — |
| gh | 2.105.0 [VERIFIED] | "no deploy run active" gate | 207 step 0 pattern |
| jq | 1.8.2 [VERIFIED] | Every parse in the scripts | — |
| node | 24.21.0 [VERIFIED] | `probe-hosted.mjs`, the PostHog self-test stand-in | Node 24 floor |
| bash | 3.2.57 (`/bin/bash`, macOS) [VERIFIED] | The sitting script and its self-test run under it | The 189.1.2 library runs sittings under `/bin/bash` |

### Supporting (in-repo)
| File | Purpose | When to Use |
|------|---------|-------------|
| `infra/scripts/check-bootstrap.sh` + `apps/supabase/scripts/isolated-instance.sh` | Isolated Postgres with the migrations applied | Model of the settings command's check |
| `infra/scripts/running-image-digest.sh` | The digest the service runs now | Rollback step 1 and the restore |
| `infra/scripts/request-loop.sh` | Counts non-2xx answers during a rollout | Optional, during the rollback rehearsal (185-16 precedent) |
| `infra/scripts/probe-hosted.mjs` | Conformance probe | Production pre-launch check |
| `.planning/workstreams/deployment/phases/189.1.2-…/evidence/189.1.2-sitting-selftest-lib.sh` | `st_init`, `st_stub`, `st_run`, assertions | The sitting's self-test sources it, as 207's does |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| psql script reading `\getenv` | a bash wrapper with `--check` / `--set key=value` flags that calls psql | Two files instead of one; nicer flags. Either fits D-91; the SQL-only form matches every other `infra/scripts/*.sql` and keeps the vocabulary check next to the write |
| Isolated instance check | a vitest against the shared local stack with a throwaway project row | Faster, but it writes the shared stack that `-infra` and `-gsd` also use, needs the E2E lock and cannot run in CI's `sql-lint` job before `supabase start` |
| `properties.clientBuild` filter | a HogQL search inside `$exception_list` | PostHog's own docs disagree about the list's indexing (see Sources); a top-level property needs no such knowledge |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| — | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                       OPERATOR (attended sitting, or unattended from --secrets-file for staging only)
                                   │
        ┌──────────────────────────┼─────────────────────────────────────────────────┐
        │                          │                                                 │
  psql as postgres           terraform -chdir=<aws root>                      curl / aws logs / posthog-read.sh
  (session pooler)           plan -var image_digest=<D>                              │
        │                          │                                                 │
        ▼                          ▼                                                 ▼
 public.app_settings.settings   ECS task definition (registry@D) ──► ECS service ──► CloudFront (no page cache)
  access.contestantApp              │  circuit breaker: tasks fail → back to            │
  access.contestantEditing          │  last COMPLETED deployment                        │ GET /en, /api/health
  access.underMaintenance           │                                                   ▼
  contestantApp.servedEntityTypes   └── ECR image must exist (newest 50 kept) ──►  SvelteKit server
        │                                                                              │
        │  read per document load (root +layout.ts → getAppSettings)                   │ POST /api/client-error
        │  ├─ grant holder or open project: the row, merged over shipped defaults      ▼
        │  └─ anon on closed project: 4 values only (no underMaintenance) ──►  stderr JSON line ─► CloudWatch
        │                                                                              │  (msg "Client error")
        ▼                                                                              └─► PostHog $exception
 Database enforcement, immediate on the next write:                                       (ANALYTICS_PROVIDER=posthog,
  contestantEditing → RLS conjuncts, upsert_answers OV002, storage_path_can               no Sec-GPC, route id set)
  contestantApp=false → no entity invitation honoured, identity provider registers no one
```

### Recommended Project Structure (new and changed files)
```
infra/scripts/
├── contestant-access.sql            # NEW: the D-91 command (read, or set one key of one project)
├── check-contestant-access.sh       # NEW: isolated-instance check of it, bootstrap.sql-shaped row (CI sql-lint step)
├── posthog-read.sh                  # CHANGED: fifth mode exception-count, self-test cases
└── posthog-read.test.ts             # CHANGED: the new self-test case names, usage errors
infra/README.md                      # CHANGED: § Scripts rows (new script; "five fixed questions")
.github/workflows/main.yaml          # CHANGED: sql-lint step `bash infra/scripts/check-contestant-access.sh`
scripts/tests/deploymentChecksWiring.test.ts  # CHANGED: the new check in CI, run by no script key
apps/docs/src/routes/(content)/developers-guide/deployment/
├── contestant-app-launch/+page.md   # NEW: the runbook (D-90)
├── operations/+page.md              # CHANGED: link to it
└── +page.md                         # CHANGED: the sentence that lists the deployment pages (§ near "covers election-day scaling")
apps/docs/src/routes/(content)/publishers-guide/after-publishing-the-vaa/user-support/+page.md  # CHANGED: link
apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md  # CHANGED at close: § Known residuals (budget result)
apps/docs/src/lib/navigation.config.ts   # CHANGED: one entry, committed alone (see § The runbook page)
.planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/
├── 210-session.sh                   # NEW: the sitting (D-99)
├── 210-session-selftest.sh          # NEW
└── 210-session-guide.md             # NEW
```
Names are Claude's discretion (CONTEXT); these are recommendations.

### Pattern 1: The settings command (D-91, D-92)

**What the settings are.** [VERIFIED: `packages/app-shared/src/settings/dynamicSettings.type.ts:280-302`, read this session] The `access` group's keys, verbatim: `contestantApp: boolean;`, `voterApp: boolean;`, `adminApp: boolean;`, `underMaintenance?: boolean;`, `contestantEditing?: ContestantEditing;`. The doc comment of `contestantEditing` says "`open`, everything; `nominationsLocked`, everything but its nominations; `locked`, nothing of it (its answers, profile, images and nominations), and no contestant may register." [VERIFIED: `contestantAppSettings.ts:54-67`] `Open: 'open'`, `NominationsLocked: 'nominationsLocked'`, `Locked: 'locked'`. [VERIFIED: `contestantAppSettings.ts:17-30`] `IdentityProvider: 'identity_provider'`, `Email: 'email'`, `Code: 'code'`. `servedEntityTypes: Partial<Record<ServedEntityType, { registrationModes: Array<RegistrationMode> }>>;` (`dynamicSettings.type.ts:340`), and "A stored value replaces the shipped default whole".

**The shipped defaults** [VERIFIED: `packages/app-shared/src/settings/dynamicSettings.ts:76-95`]: `access: { contestantApp: true, voterApp: true, adminApp: true, underMaintenance: false, contestantEditing: 'open' }` and `servedEntityTypes: { candidate: { registrationModes: [] } }`.

**How they are stored.** [VERIFIED: `apps/supabase/supabase/schema/106-app-settings.sql:5-16`] One row per project: `project_id uuid NOT NULL UNIQUE REFERENCES public.projects (id) ON DELETE CASCADE`, `settings jsonb NOT NULL DEFAULT '{}'::jsonb`. The column holds a deep partial; the frontend merges it member by member over the shipped defaults (`mergeSettings`, `packages/app-shared/src/utils/mergeSettings.ts`), except `SETTINGS_REPLACED_WHOLE = ['contestantApp.servedEntityTypes']` and lists, which replace whole. "Nothing validates the column on write, so a stored value may hold anything" (`106-app-settings.sql`, comment of `get_public_app_settings`). The command therefore owns the vocabulary check.

**What a production row looks like before anyone writes it.** [VERIFIED: `infra/scripts/bootstrap.sql:211-230`] `bootstrap.sql` inserts `jsonb_build_object('contestantApp', jsonb_build_object('servedEntityTypes', jsonb_build_object('candidate', jsonb_build_object('registrationModes', …))))` with `ON CONFLICT (project_id) DO NOTHING`. There is **no `access` member**, so until the first write the access values are the defaults: the Contestant App is open (`contestantApp: true`) and editing is `open`. The database agrees: `private.project_contestant_app_closed` closes only on `settings #> '{access,contestantApp}' = 'false'::jsonb` [VERIFIED: `301-auth-functions.sql:695-709`], and `private.project_contestant_editing` answers `'open'` for a row without the key. **The runbook's first step on production is a `--check` read, and closing the app until launch day is an explicit write of `contestantApp=false`.** (Open Question 4.)

**Who may write.** The command connects as `postgres`, the table's owner. `public.app_settings` has row-level security enabled but not forced (`302-rls.sql`, no `FORCE ROW LEVEL SECURITY` anywhere in `schema/`), so the owner bypasses it; locally `postgres` also has `rolbypassrls = t` [VERIFIED: `pg_roles` on the local stack]. The `private.*` helpers revoke EXECUTE from `PUBLIC, anon, authenticated, service_role` only, so `postgres` (their owner) can call them to validate the result [VERIFIED: local call answered `t|locked`]. The update fires two triggers, `set_updated_at` and `enforce_external_id_immutability` [VERIFIED: `pg_trigger` on the local stack]; neither refuses a settings change.

**The safe write** (measured this session on PostgreSQL 17.12, pure expressions, no table written):

| Form | Result |
|---|---|
| `jsonb_set('{"contestantApp":{}}', '{access,contestantApp}', 'false')` | `{"contestantApp": {}}`: **unchanged, no error** |
| `jsonb_set('{"access":{}}', '{access,contestantApp}', 'false')` | `{"access": {"contestantApp": false}}` |
| `jsonb_set(s, '{access}', CASE WHEN jsonb_typeof(s->'access')='object' THEN s->'access' ELSE '{}' END \|\| jsonb_build_object('underMaintenance', true))` on the bootstrap shape | `{"access": {"underMaintenance": true}, "contestantApp": {…unchanged…}}` |
| `jsonb_set(s, '{contestantApp,servedEntityTypes,candidate,registrationModes}', '["identity_provider"]')` with `organization` and `questions` present | only the candidate list changes; `organization` and `questions` kept |

**The read-back invariant.** Compare the roots, not `#-`. The obvious `(old #- path) = (new #- path)` reports a false difference when the write created the parent (measured: `f` on the bootstrap shape, because the new row keeps an empty `access` object). Use instead:
- `new - 'access' = old - 'access'` (every other root unchanged);
- `(new->'access') - '<key>'` equal to the old `access` (or `'{}'`) minus `<key>`;
- `new #> path = <intended value>`.

For `candidateRegistrationModes`, compare `new - 'contestantApp'` and the `contestantApp` member with its `servedEntityTypes.candidate` removed. Then call the database's own readers, `private.contestant_editing_in(new)` and `private.contestant_app_served_entity_types_valid(new)`, and `public.get_public_app_settings(project)` (no `"invalid"` in the answer). A finding raises an exception whose message begins with the script's name, and psql exits 3, as in `grant-project-admin.sql`.

**The vocabulary** (closed; anything else exits 3 before any write):

| Key given | Path | Values |
|---|---|---|
| `contestantApp` | `{access,contestantApp}` | `true`, `false` |
| `contestantEditing` | `{access,contestantEditing}` | `open`, `nominationsLocked`, `locked` |
| `underMaintenance` | `{access,underMaintenance}` | `true`, `false` |
| `candidateRegistrationModes` | `{contestantApp,servedEntityTypes,candidate,registrationModes}` | a comma list of `identity_provider`, `email`, `code`, stored once each in canonical order (as `bootstrap.sql` does); the empty list allowed |

`notifications.contestantApp` is left out of the command: its value is a localised object (`StoredNotificationSchema`, strict), not a word. The runbook names it as optional, set in Studio's table editor as `publishers-guide/app-settings` already advises. (Claude's discretion; flag to the operator.)

**Its form.** Follow `grant-project-admin.sql`: `\set ON_ERROR_STOP on`, then `\unset` and `\getenv` for each input, so that no value comes from `-v`. Inputs: `PUBLIC_PROJECT_ID` (the project, as in `grant-project-admin.sql`) and `CONTESTANT_ACCESS_SET` (`<key>=<value>`). Unset or empty means read only: the `--check` of D-91. One transaction with `SELECT … FOR UPDATE` of the row. Refuse a missing row ("run `infra/scripts/bootstrap.sql`") and a `settings` that is not an object. Print `key=value` lines before and after: `contestant_app=<v> source=stored|default`, `contestant_editing=…`, `under_maintenance=…`, `candidate_registration_modes=…`, and `open_for_voters=<bool>`, because that flag decides who sees the maintenance page. Write nothing when the value is already the stored one, so `updated_at` stays and a second run changes nothing.

**How the change is picked up.** [VERIFIED for the server side by reading; ASSUMED for the client side]
- Pages are not cached at the edge: `default_cache_behavior` uses `aws_cloudfront_cache_policy.disabled` [VERIFIED: `infra/modules/frontend-service/edge.tf:97-106`]. The root `+layout.ts` calls `dataProvider.getAppSettings` on every document load, and there is no server-side settings cache (`hooks.server.ts` memoises only `safeGetSession`, per request). **A new page load sees the change at once.**
- The database enforcement (`contestantEditing`, `contestantApp=false`) applies to the **next write**, whatever the tab shows.
- An already open tab keeps the settings its root load fetched until a full reload or an `invalidateAll`. A client-side navigation does not rerun the root universal load unless it is invalidated [ASSUMED from SvelteKit's load-rerun rules; the root server load reads `cookies` and `locals`, which SvelteKit does not track]. The runbook should say: "visitors already in the app see the change on their next reload; a locked answer is refused at once."

### Pattern 2: The check of the settings command (`check-contestant-access.sh`)

Model it on `infra/scripts/check-bootstrap.sh` (header, exit codes 0/1/2/130, `docker exec -e NAME` with every PG* variable unset, the instance stopped on every way out). Give it its own instance name and a port base 20 or more from the others: in use are 55400, 55500 (`check-schema-equivalence.sh`) and 55600 (`check-bootstrap.sh`) [VERIFIED: grep of the three scripts]. Recommended: 55700.

The steps:
1. Run `bootstrap.sql` once, which yields the production-shaped row with no `access` member.
2. Read on the fresh row: exit 0, default values printed with `source=default`, row byte-identical.
3. `underMaintenance=true`: exit 0, the value stored, every other root unchanged; then `false`.
4. `contestantEditing=locked`: then `private.project_contestant_editing(<project>)` = `locked`; then `nominationsLocked`, then `open`.
5. `contestantApp=false`: then `private.project_contestant_app_closed(<project>)` = true; then `true`.
6. `candidateRegistrationModes=identity_provider`: `get_public_app_settings` answers `["identity_provider"]`. With an `organization` entry planted first, it is kept.
7. Repeats and order: `email,identity_provider,email` is stored as `["identity_provider","email"]`.
8. Refusals, each exit 3 and the row unchanged: an unknown key, `contestantEditing=closed`, `underMaintenance=yes`, a mode outside the three, a malformed project id, a project without a settings row.
9. Idempotence: a second identical set leaves `updated_at` unchanged.

**Red first:** run the check against a copy of the script whose write is the bare `jsonb_set(settings, '{access,<key>}', …)`. Step 3 must fail (the value is not stored), which proves the check sees the defect of finding 1.

Wire it into CI's `sql-lint` job after `check-bootstrap.sh` and before the shared stack starts. Extend `scripts/tests/deploymentChecksWiring.test.ts` as it is extended for the bootstrap check: present in CI, after the bootstrap check, run by no script key. A script that writes a deployment's database gets no `package.json` key (that test's bootstrap rule). Per the standing ruling (memory: CI checks at phase end), the CI observation is one evidence run at the phase's end, not per plan.

### Pattern 3: The `exception-count` mode of `posthog-read.sh`

Add one mode beside `probe-count`, reusing its window and probe validation. The HogQL [CITED by analogy with `posthog-read.sh:106-107`, which the 188 sittings ran against project 347462]:

```
SELECT count() FROM events WHERE <window> AND event = '$exception' AND properties.clientBuild = '<probe>'
```
- Prints `ph_exception_events=<n>`. `--probe` is required and keeps the existing pattern `^[A-Za-z0-9_-]{1,64}$`, which admits `probe-210-<12 letters>` and no quote.
- In `printf`, `$exception` must sit inside the format's single quotes or be escaped (`\$exception`), as the `privacy` query escapes `\$ip`.
- Update the header ("one of five fixed questions"), `USAGE_LINE`, the mode `case`, the stand-in, and `infra/README.md` § Scripts.
- The stand-in answers a query whose text includes `$exception` with `[2]`, and records `exception=yes` in its request log.
- `posthog-read.test.ts` adds `exception-count-prints-count` and `exception-count-sends-the-event-and-the-probe` to the required case list, plus a usage error for `exception-count` without `--probe`. Seen red before the mode exists.

**Authentication** is unchanged: `POSTHOG_PERSONAL_API_KEY` from the environment, written only to a header file in a `umask 077` temporary directory. In the 188 sittings the key came from the keychain item `openvaa-staging-posthog-read` "into the one command and never printed", for PostHog project `347462` [CITED: `.planning/workstreams/deployment/phases/188-…/evidence/188-11-capture-and-refusals.md`]. The sitting derives it from that keychain item (bounded, as 207 derives the smoke contestant), so the secrets file need not hold it.

**Arrival lag.** 188-12 read a stable count 2.5 minutes after the post, and 188-13 read five times at 2-minute intervals. Staging's `ANALYTICS_FLUSH_INTERVAL_MS = "2000"` [VERIFIED: `infra/envs/staging/aws/terraform.tfvars:42`]. Poll every 60 s for up to 10 minutes. Whether PostHog's error-tracking ingestion stores a `$exception` event in `events` under the same lag is not known [ASSUMED]. The first read is the falsification: if it stays 0, check in PostHog's SQL editor before concluding that the event did not arrive (the posthog-read header asks this of every new query).

### Pattern 4: The rollback by digest (D-94 layer 2)

The mechanics on the tree:
- [VERIFIED: `infra/modules/frontend-service/service.tf:24-27`] The task definition's image is `"${var.registry_url}@${var.image_digest}"`. No variable file holds `image_digest` (infra/README § How a hand plan names the image).
- [VERIFIED: `service.tf:99-102`] `deployment_circuit_breaker { enable = true  rollback = true }`, with `wait_for_steady_state = true`.
- [VERIFIED: `infra/modules/registry/README.md:5,15,19`] Tags are immutable; `max_images` defaults to `50`; "An expired image cannot be deployed again, so `max_images` bounds how far back a rollback can reach."
- `build-push-image.sh`: "The image tag is the full commit id of HEAD, and the image's BUILD_SHA is the same string", and `/api/health` serves that build id (207's `health_build` reads `.build`).

The apply form (as 207's step 6, without overrides):

```bash
T=infra/envs/<key>/aws        # downstream: infra/envs/nuorten-2027/aws in OpenVAA/deploy-nuortenvaalikone
R=$(infra/scripts/running-image-digest.sh --cluster openvaa-<key> --service openvaa-<key>-frontend \
  | sed -n 's/^running_image_digest=//p')      # record R first (status read on its own line in the script)
P=$(aws ecr describe-images --repository-name <repository> \
  --image-ids imageTag=<last good commit> --query 'imageDetails[0].imageDigest' --output text)
terraform -chdir="$T" plan -input=false -no-color -var "image_digest=$P" -out=tfplan
# gate: the plan's changes are exactly
#   delete-create module.frontend.aws_ecs_task_definition.app
#   update module.frontend.aws_ecs_service.app
terraform -chdir="$T" apply -input=false -no-color tfplan
aws ecs wait services-stable --cluster openvaa-<key> --services openvaa-<key>-frontend
curl -sS https://<domain>/api/health    # .build == <last good commit>
```

The restore is the same with `R`, followed by a `-detailed-exitcode` plan with `R` that exits 0 (`No changes`); this is 207's step 8 check.

The names [VERIFIED: infra/README § Adding a deployment, `deployments.auto.tfvars.json`, `service.tf:5-8`]:
- staging: cluster `openvaa-staging`, service `openvaa-staging-frontend`, repository `openvaa-frontend` (`registry_name`), log group `/openvaa/staging/frontend`;
- `nuorten-2027`: the derived names `openvaa-nuorten-2027` and `openvaa-nuorten-2027-frontend`, log group `/openvaa/nuorten-2027/frontend`.

Its AWS root is in the downstream repository, and its deploy entry names no `github_environment`, so its deploy job has no reviewer gate. The rollback hand apply is made from a clone of that repository. Read the names from `terraform output` (`cluster_name`, `service_name`, `log_group_name`) as 207 step 0 does, rather than deriving them.

**Choosing P on staging.** Staging images are built from source-only commits: `build-push-image.sh` refuses a tree holding `.planning/`. So "the previous good commit" is not a commit of this branch. Recommend the script lists the repository's images newest first (`aws ecr describe-images --repository-name openvaa-frontend --query 'reverse(sort_by(imageDetails,&imagePushedAt))[:5].[imageTags[0],imageDigest]'`) and takes the newest whose digest differs from `R`, unless `--rollback-to <40-hex tag>` names it. Record both tags and digests; gate on the digest form and on `P != R`.

**What the 2026-11-13 staging rehearsal recorded** [CITED: `.planning/workstreams/deployment/phases/185-aws-frontend-stack-first-apply-by-hand/evidence/185-16-rollout-alert-signal.md`]: a revision with `ORIGIN` omitted (`-var 'omit_environment=["ORIGIN"]'`); `s10_plan_line=Plan: 1 to add, 1 to change, 1 to destroy.` with exactly `update module.frontend.aws_ecs_service.app` and `delete-create module.frontend.aws_ecs_task_definition.app`; `FAULT_APPLY_EXIT=1`, `ROLLBACK=yes`, `ROLLOUT_STATE_REASON=ECS deployment circuit breaker: tasks failed to start.`, `FAILED_TASKS=3`, `OLD_TARGET_HEALTHY_THROUGHOUT=yes`, `SNS_DELIVERED=1`, `LOOP_FAULT=requests=692 non_2xx=0`. It was run as `AWS_PROFILE=openvaa-admin`, region `eu-north-1`. Steady 72 s after the rollback (Operations § Rollback). **Layer 1 is rehearsed; layer 2 (a hand apply of an older digest and back) has not been run on staging.** It is new in this sitting.

**Two side effects to write into the runbook:**
- After a layer-2 rollback, the Terraform state names `P`. The next push to `deploy/<key>` builds and applies a fresh digest, so nothing drifts.
- The pipeline's concurrency group `aws-pipeline` [VERIFIED: `.github/workflows/deploy.yml:51-52`] serialises the repository's runs. It does not serialise a hand apply against a run, so the "no run active" gate (`gh run list --workflow deploy.yml`, 207 step 0) is the only guard.

### Pattern 5: The client error probe (D-98 step 3)

The endpoint's rules [VERIFIED: `handler.ts`, `sameOriginJson.ts`, `scrub.ts:160-174`, `clientErrorReport.ts:36,54,57`, read this session]:
- same origin by `Sec-Fetch-Site: same-origin`, or by `Origin` equal to the server's origin when that header is absent (curl sends none);
- `Content-Type: application/json`;
- a body of at most 4096 bytes;
- the strict wire schema: `kind` one of `['error', 'rejection', 'navigation']`, `routeId` string or null, `build`, an optional `status` (navigation only), `error: { type, message?, frames: [] }`.

The answer is 204, or 429 over the bucket (60 burst, 1/s). The PostHog forward happens only without a `sec-gpc` header. The record becomes an `$exception` event only when its route id is a page route of an app, because `toExceptionEvent` returns `undefined` when `attributes.app` is not an app.

A body that passes, every value checked:
- `routeId` `/(voters)/elections` is `ROUTE.Elections` (`` `${VOTER}/elections` `` with `VOTER = '/(voters)'`, `route.ts:50,112`) and a key of `PAGEVIEW_ROUTES` (`pageviewRoutes.ts:43`);
- the E2E spec uses the same id (`VOTER_ROUTE_ID`, `client-error-reporting.spec.ts:26`);
- a `TypeError` keeps its message, so `probe <nonce>` arrives verbatim (the spec's header comment).

```bash
NONCE=$(LC_ALL=C tr -dc 'a-z' < /dev/urandom | head -c 12)
PROBE="probe-210-$NONCE"
printf '{"kind":"error","routeId":"/(voters)/elections","build":"%s","error":{"type":"TypeError","message":"probe %s","frames":[]}}' \
  "$PROBE" "$NONCE" > "$SCRATCH/report.json"
curl -sS -m 20 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Content-Type: application/json' -H "Origin: https://staging.openvaa.org" \
  --data-binary @"$SCRATCH/report.json" https://staging.openvaa.org/api/client-error   # expect 204
```
`url.origin` behind CloudFront is the `ORIGIN` the task sets (edge.tf: "the application's public origin is fixed by ORIGIN"). Staging sets `ORIGIN = "https://staging.openvaa.org"` and serves `PUBLIC_PROJECT_ID = "00000000-0000-0000-0000-000000000001"` [VERIFIED: `infra/envs/staging/aws/terraform.tfvars:29-30`], so `Origin: https://staging.openvaa.org` matches. This is [ASSUMED] until the first post answers 204; a 403 means the origin did not match.

The Logs Insights read is the Operations query narrowed to the probe:
```
fields @timestamp, attributes.app, attributes.routeId, err.type, attributes.clientBuild, attributes.build
| filter msg = "Client error" and attributes.clientBuild = "probe-210-<nonce>"
| stats count() as n
```
Expect `n = 1`, with `attributes.app` `voter`. The PostHog read is `posthog-read.sh --project 347462 --mode exception-count --probe probe-210-<nonce> --since <post time - 1 min> --until <now>`; expect `ph_exception_events=1`. The record carries no visitor data, and the probe's text is the script's own.

### Pattern 6: The sitting script, copied, not factored (D-99)

**Reusable from `207-session-1.sh`** (all read this session):
- the secrets-file machinery: `mode_of`, `is_set`, `bounded` (perl `alarm`), `load_secrets` (parse, allowed names only, never source), `derive_secrets` (Management API pooler host, `verify-full` against `infra/certs/supabase-root-2021-ca.crt`, keychain items within 30 s), `required_secrets`, and the file-location refusals (mode 600/400; outside the tree or ignored by Git);
- the record: `emit`, `emit_mode`, `recall`, `--from` resume, the record refused inside the repository;
- the gates: `gate` (`GATE_FAIL step=N reason=…`, exit 3), `ask` (unattended → `gate … unattended-question`), `confirm` (unattended → `stepN_confirmed=y unattended=yes`), `need_env`, `nap` (`SITTING_NO_WAIT`);
- reads: `health_build`, `mgmt` (token on stdin), `sql`, `plan_changes` (actions and addresses only, no values), `logs_query` / `log_count`;
- step 0's account, terraform and "no deploy run active" preconditions, and step 6/8's digest plan gate (`cmp` against the two expected change lines).

`await_staging_approval` is **not** needed: the rehearsal makes no deploy.

**Copy, don't factor.** `207-session-1.sh` is the file 207-09 is about to run (`207-09-SUMMARY.md`: "status: in progress", Task 2 pending). Moving its helpers into a shared file now changes a script whose self-test and guide the operator's next sitting depends on. Copy the helper block into `210-session.sh`, with a header line naming its origin, and source the same self-test library (`189.1.2-sitting-selftest-lib.sh`) from the self-test. Factoring can follow once 207 closes. (Claude's discretion; reversible.)

**What 210 adds:**
- the steps of D-98, in order;
- the secret names `PG*`, `SUPABASE_ACCESS_TOKEN` (pooler derivation only), `SUPABASE_PUBLISHABLE_KEY` (the staging wrong-secret POST, if it needs one), `POSTHOG_PERSONAL_API_KEY` (keychain derivation), and the smoke contestant (only if the restore runs the deployed smoke);
- a refusal of every production step under `--secrets-file`;
- an exit trap that restores staging (below).

**The exit trap.** The settings half is a bounded, idempotent psql call. If `MAINTENANCE_ON=yes` is recorded and no `MAINTENANCE_OFF=yes` follows it, set `underMaintenance=false` and read it back. The digest half must not be an unconditional `terraform apply` in a trap. If `ROLLBACK_APPLIED=yes` is recorded with no `RESTORE_DONE=yes`, run the same gated restore function: plan with the recorded `R`, check that it makes exactly the two expected changes, apply, wait for stability. If that gate fails, print the exact restore command and exit 3 with `RESTORE_PENDING=yes`. The unattended mode's standing rule (memory: Claude applies staging changes without asking; mismatches still stop) fits this: a plan that differs stops.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| A JSON merge into the settings column | string concatenation, or a JS read-modify-write | `jsonb_set` on the parent with `\|\|`, inside one `UPDATE … WHERE project_id` | Atomic; no read-modify-write race with an admin's write |
| Validating the stored result | a copy of the vocabulary rules in bash | `private.contestant_editing_in`, `private.contestant_app_served_entity_types_valid`, `public.get_public_app_settings` | They are the readers the RLS and the frontend use |
| An isolated database for the check | a hand-made Docker Postgres | `apps/supabase/scripts/isolated-instance.sh` | Migrations, auth and storage schemas as hosted |
| The running digest | `aws ecs describe-*` + parse | `infra/scripts/running-image-digest.sh` | Reads only the image field; refuses a tag-named image |
| Plan inspection | grep of plan text | `terraform show -json` → `.resource_changes` (207's `plan_changes`) | No values printed; exact addresses |
| PostHog reads | ad hoc curl | `posthog-read.sh` (new mode) | Key never printed, body never printed, named counts only |
| The sitting's stubs | new stub framework | `189.1.2-sitting-selftest-lib.sh` | Already used by 207 and 189.1.2 |
| A maintenance page served at the edge | a CloudFront S3 origin now | nothing (deferred, D-92) | Out of scope |

**Key insight:** every piece of this phase is an operator command against a system with exactly one copy of its data. The value is in refusals and read-backs, not in new mechanisms.

## The runbook page (D-90)

**Form.** Copy the Operations page's shape [VERIFIED: `apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md:1-5`]: "Each section below says when the procedure is used, gives its command and the result to expect, and links to the step of the staging runbooks where it was carried out and measured." Every section has a **When:** line, then the command, then the expected result, then the dated staging observation with a GitHub `main` link. Recommended headings:
- Before launch: the pre-launch checks;
- Opening the Contestant App;
- Locking answers (`nominationsLocked` first, then `locked`);
- Re-opening;
- Closing the app;
- Incident: maintenance page;
- Incident: rollback (three layers);
- Incident: errors and support (the Admin App tools, the Logs Insights query, `$exception`);
- Capacity (D-96 marker);
- What the runbook does not cover (the edge maintenance page, FUT-10).

**What it must state that the code says and no doc says today:**
- the closed-project limit of the maintenance page (`supabaseDataProvider.ts:111`);
- `underMaintenance` hides the UI but refuses no write, so lock editing as well when writes must stop;
- a production row from `bootstrap.sql` has no `access` member, so the app is open by default;
- open tabs pick a change up on reload, while the database refuses a locked write at once;
- `voterApp` is separate from `open_for_voters`.

**Downstream naming.** It names the production project only by its root `infra/envs/nuorten-2027/supabase` in `OpenVAA/deploy-nuortenvaalikone`; no ref, key or address (CONTEXT D-90; ROADMAP § Contact with other workstreams).

**Links in.**
- Operations: a sentence near the top, and § Rollback.
- `developers-guide/deployment/+page.md`: the sentence "[Hosted Supabase settings](…) lists every setting the Supabase root writes, and [Operations](…) covers election-day scaling, …" [VERIFIED: line found by grep at 310].
- `publishers-guide/after-publishing-the-vaa/user-support/+page.md` (9 lines today).

**Validation.** `cd apps/docs && npx tsx scripts/validate-links.ts --check --scope /developers-guide/deployment/**` (classes `md-link`, `nav-route`, `anchor`, `github-path`, `inbound`). Then `yarn workspace @openvaa/docs build` and the root `yarn format:check`. A `github-path` link must name a file tracked on the checked-out branch.

**Committing only this phase's hunk of `navigation.config.ts`.** The working tree has an unrelated, unformatted regeneration of that file: tabs and double quotes, `252 insertions(+), 252 deletions(-)` against HEAD [VERIFIED: `git diff --stat`]. The generator (`apps/docs/scripts/generate-navigation-config.ts`) writes a fixed path, `CONFIG_FILE = path.join(__dirname, '../src/lib/navigation.config.ts')`, and merges with the current file. Run in this tree, it would rewrite someone else's uncommitted change. Recommended procedure (non-interactive, touches neither the working tree nor other staged paths):

```bash
S=<scratchpad>/nav; git worktree add --detach "$S" HEAD
cp "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md" \
   "$S/apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"   # mkdir -p first
(cd "$S/apps/docs" && "$REPO/node_modules/.bin/tsx" scripts/generate-navigation-config.ts)
"$REPO/node_modules/.bin/prettier" --write "$S/apps/docs/src/lib/navigation.config.ts"
git -C "$S" diff -- apps/docs/src/lib/navigation.config.ts > "$S.patch"   # expect one added entry, nothing else
git apply --cached --check "$S.patch" && git apply --cached "$S.patch"
git add "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"   # and the other own docs files, by path
git diff --cached --name-only        # must list exactly this plan's files
git commit -m "…"                    # no paths: commits the index, so the navigation hunk goes in as staged
git worktree remove --force "$S"
```

Notes for the planner:
- `git apply --cached` applies the patch to the index copy only, which is HEAD's copy, because nobody has staged that file. The working-tree file keeps its unrelated changes; its diff against the new index then still shows them, plus nothing of ours.
- Commit with explicit paths only and never `git add -A`. A path-limited `git commit -- <paths>` takes those paths from the working tree, so for `navigation.config.ts` commit from the index instead: stage the page with `git add <page>`, then run `git commit` with no paths. First check `git diff --cached --name-only` and confirm it lists exactly the intended files, because other agents may have staged paths in this tree.
- Read the patch before applying it. If the generator added a "New" marker comment or reordered entries, hand-edit the scratch copy. HEAD's file has no "New" comments [VERIFIED: `git show HEAD:… | grep -c New` = 0], so a new entry is plain `{ title: '…', route: '/developers-guide/deployment/contestant-app-launch' }`.
- In the main repository, `.planning/` commits may need `--no-verify` (memory: the husky/lint-staged hook aborts them). The docs commit is not `.planning`, so run the hooks there, or record why they were skipped.

## Pre-launch checks on the production project (D-97)

| Check | Command | Read-only? | Notes |
|---|---|---|---|
| Conformance probe | `node infra/scripts/probe-hosted.mjs --root <downstream clone>/infra/envs/nuorten-2027/supabase` | Yes (GETs, a `check-code` of a random code, an empty POST to `identity-callback`) | [VERIFIED: `probe-hosted.mjs` header and `parseArguments` resolve an absolute root as given]. It compares against **this** tree's `config.toml`, functions and migrations, so run it from an upstream checkout at the version downstream deployed, or read a function/migration finding as version skew first (Pitfall 6). Needs `SUPABASE_ACCESS_TOKEN` that reaches the production project's organisation, `SUPABASE_PUBLISHABLE_KEY` of production, and `PG*` (session pooler, user `postgres.<ref>`, not port 6543) |
| Todo check 1 | `curl -sS -o … -w '%{http_code}' -X POST -H 'x-identity-callback-secret: wrong-<random>' -H 'Content-Type: application/json' --data '{}' https://<ref>.supabase.co/functions/v1/identity-callback` → `401`, body `{"result":"refused"}` | Yes: refused at step 0 before the body or the environment is read (`index.ts` step 0) | If the function secret is unset on production, the answer is `500 {"result":"configuration"}`, itself a finding. Whether the gateway wants an `apikey` header for a `verify_jwt = false` function: the probe's keyless POST was answered `401 refused` on staging (189-05), so none [CITED: the todo] |
| Deployment settings | `psql -X -f infra/scripts/check-deployment-settings.sql` | Yes | exit 0 and `access_caller_max=<n>` |
| Phase 202 carry | `select default_locale from public.projects where id = '<project>'` → `fi` | Yes | |
| Phase 203 carry | `select customization #> array['translationOverrides','dynamic.appName'] is not null from public.app_settings where project_id = '<project>'` | Yes | `translationOverrides` is `z.record(z.string(), LocalizedStringSchema)` (`storedCustomization.schema.ts:39`); the key contains a dot, so use the array path, not `'{…}'` text |
| Boot log | Logs Insights on `/openvaa/nuorten-2027/frontend`: `filter @message like "but this build's base locale is" \| stats count() as n` → 0 | Yes | The literal is in `projectDefaultLocale.ts:91`, logged at boot by `hooks.server.ts` `init` |
| Launch state | `PUBLIC_PROJECT_ID=<project> psql -X -f infra/scripts/contestant-access.sql` (no `CONTESTANT_ACCESS_SET`) | Yes | Recorded as the launch state |

**On staging, not production** (D-97): checks 2–4 and the shared budget.
- **Check 2** (function secret unset → `500 configuration`) cannot be made on staging through Terraform without setting `identity_provider = null`, because `identity_callback_server_secret` is required while it is set (`infra/envs/staging/supabase/variables.tf:111`). Doing so removes all six IdP secrets and is a hosted-settings apply and its reversal. The code fact is proven by `serverCredential.test.ts` ("throws ERR_ENV_UNCONFIGURED naming the variable when the secret is %s") and by `index.ts` step 0's comment. One local observation (a POST with the header to the local stack's default edge runtime, which carries no IdP secret) would falsify it cheaply. Recommendation: local observation plus the code facts; no staging change. **Operator decision.**
- **Check 3** is superseded (Summary, finding 3). Record `requiredEnv.test.ts` ("reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up…") and `hooks.server.ts:184-185`. The deployed behaviour would be a circuit-breaker rollback, already rehearsed in layer 1.
- **Check 4** (a bank sign-in completes on staging with Idura's test environment; `identity_provider_type = "idura-ftn"` [VERIFIED: `infra/envs/staging/aws/terraform.tfvars:24`]) needs a person in a browser with a test identity. It is an attended step: the script asks for it and refuses it under `--secrets-file`.
- **The shared budget.** 207-09's candidate load run may already settle the email-path half. It counts `Contestant sign-in failed:` by message per step, and records `BOUND=auth` if the server's sign-ins hit the auth service's limit. Read 207-09's evidence before scheduling the 31-wrong-sign-ins procedure; run only the half 207-09 did not settle (the code path through `account-access`). The todo's closing edits are: move it to `completed/` with dated results; update the authentication page's § Known residuals item "The code sign-in spends one sign-in budget for the whole deployment, and whether that is a risk is still to be checked." [VERIFIED: `backend/authentication/+page.md:188`]; and close the merged 179.1 todo with it.

## E2E impact

No served file changes:
- the settings command, its check and the PostHog mode are `infra/` scripts, which no Playwright project imports or drives;
- the docs site is not under the suite (`tests/playwright.config.ts` names no docs project; grep found none);
- the sitting is under `.planning/`.

So, per CLAUDE.md's ruling, **no plan makes a targeted run**. The projects that already pin the behaviour the runbook cites are `perm-access-disable` (the three `access.*` modes, including `underMaintenance` on an open project), `perm-closed-project` and `perm-candidate-editing` (`act-as-locks.spec.ts`). Cite them; do not re-run them for this phase.

**Phase end:** one full run (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset`, under `flock -o "$HOME/.openvaa-e2e-v2.lock"`), judged against **the last full run on record at that time**, today `206-full`, 1018/1018 at `d8666e2dd` (STATE.md), with summed deltas of 0 from this phase. If 207 runs a gap round with code before 210 closes, that round's full run becomes the baseline. `tests/e2e-runs/206-full` is not on this disk, so the baseline is the record `206-13-full-run.md`. Do not run it beside the isolated-instance check or a docs build (memory: concurrent load turns runs red).

## Common Pitfalls

### Pitfall 1: The settings write that changes nothing
**What goes wrong:** `jsonb_set(settings, '{access,underMaintenance}', 'true')` on a row with no `access` member returns the row unchanged, without an error; the operator sees exit 0 and a page with no maintenance.
**Why it happens:** `jsonb_set` creates only the last path element (measured this session).
**How to avoid:** build the parent; read the value back and compare it; check red against the bare form.
**Warning signs:** `updated_at` changed but `settings #> path` is null.

### Pitfall 2: The rehearsal passes where production would fail (maintenance on a closed project)
**What goes wrong:** staging is open to voters, so anon sees the maintenance page; on production, closed to voters during registration, the candidates' login page does not show it.
**How to avoid:** the script reads and records `open_for_voters`; the runbook states the limit; the operator decides whether to fix it (Open Question 1).
**Warning signs:** `open_for_voters=true` in the staging record.

### Pitfall 3: A hand apply racing a deploy run
**What goes wrong:** a saved plan is refused once the state has changed under it, or the run turns red at its apply (infra/README § Recovery).
**How to avoid:** "no deploy.yml run active" gate before every plan, as 207 step 0; never during the downstream repository's runs either (the production rollback is made from that repository).

### Pitfall 4: Rolling back to an image the registry has expired
**What goes wrong:** `describe-images` finds no tag; the plan cannot pull.
**How to avoid:** resolve `P` through ECR before planning; the runbook states the 50-image window; downstream deploys count against the downstream repository, not staging's.

### Pitfall 5: The probe error that never reaches PostHog
**What goes wrong:** a post with `routeId: null`, a non-page route, or a `Sec-GPC` header is logged but not forwarded; `exception-count` reads 0 and the leg is wrongly declared broken.
**How to avoid:** the body of Pattern 5 exactly; no `Sec-GPC`; read the CloudWatch line first (it proves the post), then PostHog.

### Pitfall 6: Version skew in the production probe
**What goes wrong:** `probe-hosted.mjs` reads the expected functions, buckets and migrations from the upstream checkout it runs from; a downstream deploy of an older upstream version shows function or policy findings that are skew, not defects.
**How to avoid:** run it from an upstream worktree at the upstream commit the downstream deploy pinned; record that commit.

### Pitfall 7: A trap that applies Terraform without its gate
**What goes wrong:** an EXIT trap restoring the digest applies whatever the plan says after an interrupted step.
**How to avoid:** the trap calls the same gated restore (Pattern 6); on a gate failure it prints the command and stops.

### Pitfall 8: Committing other agents' changes
**What goes wrong:** `git add apps/docs` or `git commit -a` sweeps up the ~45 unrelated modified paths (generated component docs, the unformatted navigation file).
**How to avoid:** explicit paths, `git apply --cached` for the navigation hunk, and a check of `git diff --cached --name-only` before each commit.

### Pitfall 9: The D-96 marker left in the page
**What goes wrong:** the approval (SC4) is asked while the capacity section still holds the fill-in.
**How to avoid:** a fixed marker string (e.g. `<!-- 210: capacity figure pending 207-09 -->`). The closing plan greps for it to be absent before asking. A plain HTML comment survives the docs build invisibly, so the grep is the gate.

### Pitfall 10: An unattended run reaching production
**What goes wrong:** the secrets file's staging credentials are used against production.
**How to avoid:** every production step starts with `[ "$UNATTENDED" = no ] || gate N production-step-is-attended-only`. The script also checks that `PGHOST`'s ref is the production ref given on the command line (`--production-ref`) and not staging's. The self-test pins both.

## Code Examples

### The guarded write (shape; the script's own text is the executor's)
```sql
-- Source: measured on PostgreSQL 17.12 this session; vocabulary from contestantAppSettings.ts:17-81
UPDATE public.app_settings s
SET settings = jsonb_set(
      s.settings, '{access}',
      CASE WHEN jsonb_typeof(s.settings -> 'access') = 'object' THEN s.settings -> 'access' ELSE '{}'::jsonb END
        || jsonb_build_object(:'access_key', :'access_value'::jsonb))
WHERE s.project_id = :'project_id'::uuid
  AND jsonb_typeof(s.settings) = 'object'
  AND s.settings #> ARRAY['access', :'access_key'] IS DISTINCT FROM :'access_value'::jsonb
RETURNING s.settings #> ARRAY['access', :'access_key'] AS stored;
```
`access_key` and `access_value` are set only after the vocabulary has admitted them (for example, `underMaintenance` and `true`). They come from `\getenv`, never from `-v`.

### Reading the effective values (defaults where unstored)
```sql
SELECT
  COALESCE(s.settings #> '{access,contestantApp}', 'true'::jsonb)          AS contestant_app,
  COALESCE(private.contestant_editing_in(s.settings), 'open')             AS contestant_editing,
  COALESCE(s.settings #> '{access,underMaintenance}', 'false'::jsonb)     AS under_maintenance,
  s.settings #> '{contestantApp,servedEntityTypes,candidate,registrationModes}' AS candidate_modes,
  p.open_for_voters
FROM public.projects p LEFT JOIN public.app_settings s ON s.project_id = p.id
WHERE p.id = :'project_id'::uuid;
```
The defaults are the shipped ones [VERIFIED: `dynamicSettings.ts:76-82`]. Mark each with `source=stored|default`.

### Reading the maintenance page over HTTPS
The root layout renders `MaintenancePage` and appends the localised `maintenance.title` to the document title. In English that is `"title": "Under Maintenance"` [VERIFIED: `apps/frontend/messages/en/maintenance.json:3`]. Read `curl -sS https://staging.openvaa.org/en` and match `Under Maintenance` in `<title>`. That the server-rendered HTML already carries the maintenance branch (not `Loading`) is [ASSUMED]: confirm it once locally against the dev server during the agent plans, under the E2E lock, on a throwaway project, or by the first staging read.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Studio table editor for app settings (`publishers-guide/app-settings` advice) | A named psql command with a closed vocabulary and read-back | This phase | SC1 names a command |
| Rollback only by the circuit breaker, or by a fix forward | Also a hand apply of an older digest within the registry window | This phase (rehearsed in the sitting) | Faster than a pipeline round-trip for a misbehaving frontend |
| Anon key in the todo's check 1 | Publishable key (legacy keys disabled since 189.1.2) | Phase 196 / OPS-01 | The todo's wording is stale; the POST needs no key at all |

**Deprecated/outdated:** the todo's check 3 as written (superseded by the start-up rule; see § Pre-launch checks).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | An open tab keeps its loaded settings until a reload (the root load does not rerun on client navigation) | Pattern 1 | The runbook's "reload" sentence is too conservative; harmless |
| A2 | PostHog stores the relayed `$exception` in `events` and makes it queryable within about 10 minutes, with `properties.clientBuild` as sent | Pattern 3 | `exception-count` reads 0; check in the SQL editor; the leg may need PostHog's error-tracking settings |
| A3 | `Origin: https://staging.openvaa.org` equals the server's `url.origin` behind CloudFront | Pattern 5 | 403; use `Sec-Fetch-Site: same-origin` instead |
| A4 | The server-rendered HTML of `/en` under maintenance carries the maintenance title | Code Examples | The HTTPS read cannot see it; read `/api/health` plus a browser instead |
| A5 | `postgres` through the hosted session pooler bypasses RLS on `app_settings` as table owner (as locally) | Pattern 1 | The update matches zero rows; the read-back gate catches it (exit 3) |
| A6 | The operator's `SUPABASE_ACCESS_TOKEN` reaches the production project's organisation | Pre-launch checks | The probe exits 2 (`COULD NOT RUN management`); ask downstream for a token |
| A7 | `nuorten-2027` will be closed to voters (`open_for_voters = false`) while candidates register | Summary finding 2 | If open, the maintenance limit does not bite; the runbook still states it |
| A8 | The production deploy's names are the derived `openvaa-nuorten-2027*` | Pattern 4 | Read from `terraform output` anyway |

## Open Questions

1. **The maintenance page on a closed project (operator).**
   - Known: `underMaintenance` is not among the four values `get_public_app_settings` answers, so anonymous visitors of a closed project never see it (`supabaseDataProvider.ts:111`).
   - Unclear: whether the operator needs the Contestant App's login and registration pages to show maintenance during an incident before voters open.
   - Recommendation: keep D-92 and document the limit. For an incident during registration, combine `contestantEditing=locked` (stops every write at once) with `underMaintenance=true` (signed-in users see the page). Treat a fifth public value as a gap round if the operator wants it: a migration, a frontend change, and an E2E test in `perm-closed-project`.
2. **Todo checks 2 and 3 (operator).** Recommendation: check 3 recorded as superseded by the start-up rule; check 2 shown locally with the code facts, not on staging. The alternative is a Supabase-root apply on staging with `identity_provider = null` and its reversal.
3. **The shared sign-in budget.** Read 207-09's evidence first; schedule only the half it does not settle.
4. **Launch-day starting state (operator).** A bootstrapped production project serves an open Contestant App. Should the runbook's first production action be `contestantApp=false` until launch? Recommended yes. The read-only `--check` in the session only records the state.
5. **`notifications.contestantApp` in the command?** Recommended no (Pattern 1); confirm.
6. **The digest picked for the staging rollback.** Recommended: the newest ECR image older than the running one, unless `--rollback-to` names a tag.
7. **207-09 ordering.** D-96's figure, and possibly the budget, come from 207-09, which has not run. The agent plans can run now; the checkpoint plan waits for `207-09-session-1.md`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase | `check-contestant-access.sh` (isolated instance), local observations | ✓ | Docker 29.7.2; `supabase_db_openvaa-local` up | — |
| psql | the command, production reads | ✓ | 17.6 | `docker exec … psql` locally |
| Terraform | digest rollback | ✓ | 1.17.2 | — |
| AWS CLI + SSO `openvaa-admin` | ECS, ECR, Logs Insights | CLI ✓; session operator-only | 2.34.7 | none; operator |
| gh | no-run-active gate | ✓ | 2.105.0 | — |
| jq, node, perl, openssl | scripts, self-tests | ✓ | jq 1.8.2, node 24.21.0 | — |
| shellcheck | optional lint of the new bash | ✗ | — | `bash -n` and the self-test |
| A downstream clone (`OpenVAA/deploy-nuortenvaalikone`) | production probe root, production rollback | operator's | — | none; operator |
| PostHog read key (keychain `openvaa-staging-posthog-read`) | `exception-count` on staging | operator's keychain | — | PostHog UI read by hand |
| Idura test identities | todo check 4 on staging | operator | — | none |

**Missing dependencies with no fallback:** none for the agent plans. The sitting needs the operator's machine and sessions.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (`infra/vitest.config.ts` → `infra/scripts/**/*.test.ts`; root `scripts/tests`; `apps/docs` server project); bash self-tests (`posthog-read.sh --self-test`, `210-session-selftest.sh` on the 189.1.2 library); `check-contestant-access.sh` (isolated instance); Playwright through `tests/scripts/e2e-run.sh` (phase end only) |
| Config file | `infra/vitest.config.ts`; `scripts/vitest.config.ts` (workspace `@openvaa/repo-gates`, whose `test:unit` runs `scripts/tests/*.test.ts` through turbo); `apps/docs` vitest `--project server`; `tests/playwright.config.ts` |
| Quick run command | `yarn test:unit:infra posthog-read`; `bash infra/scripts/posthog-read.sh --self-test`; `bash infra/scripts/check-contestant-access.sh`; `bash .planning/…/evidence/210-session-selftest.sh`; `bash -n <script>` |
| Full suite command | `yarn test:unit` (includes `test:unit:infra`); the phase's full E2E run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset` |

### Phase Requirements → Test Map
| Req / SC | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| OPS-04 / SC1 | The settings command reads the four values with their source, and `open_for_voters` | integration (isolated instance) | `bash infra/scripts/check-contestant-access.sh` | ❌ Wave 0 |
| OPS-04 / SC1 | It sets each key, changes nothing else, is idempotent, and is refused outside the vocabulary (exit 3, row unchanged); red against the bare `jsonb_set` mutant | integration | same, plus `--script <mutant>` | ❌ Wave 0 |
| OPS-04 / SC1 | The check runs in CI's `sql-lint` and by no script key | static vitest | `yarn workspace @openvaa/repo-gates vitest run tests/deploymentChecksWiring.test.ts` | ✅ extend |
| OPS-04 / SC2 (arrival) | `exception-count` builds the HogQL with `$exception`, the probe and the window, prints one named count, never the key or a body | self-test + vitest | `yarn test:unit:infra posthog-read` | ✅ extend (red first) |
| OPS-04 / SC1 | The runbook page exists, is in the navigation, and every link, anchor, GitHub path and inbound link resolves | docs check | `cd apps/docs && npx tsx scripts/validate-links.ts --check`; `yarn workspace @openvaa/docs build`; `yarn format:check` | ❌ Wave 0 (page) |
| OPS-04 / SC1 | The page names every command it covers (the settings command per action, `running-image-digest.sh`, the Logs Insights query, `posthog-read.sh --mode exception-count`, `probe-hosted.mjs`, `check-deployment-settings.sql`) and no project ref, key or address | grep in the plan's verify step | `grep -c` per command; `grep -E '[a-z]{20}\.supabase\.co'` → 0 | — |
| OPS-04 / SC2–SC3 | The sitting: every step's gate, refusal and record line; production steps refused under `--secrets-file`; the exit trap restores maintenance and the digest; no fixture secret in any stream | bash self-test (stubs for aws, terraform, curl, psql, gh, node, security) | `bash …/evidence/210-session-selftest.sh` | ❌ Wave 0 |
| OPS-04 / SC2 | Maintenance on/off, rollback and restore, the client error in CloudWatch and PostHog, staging-only auth checks | operator checkpoint | `210-session.sh` staging steps | — manual |
| OPS-04 / SC3 | Production probe, check 1, settings check, locale and app-name carries, boot log, launch-state read, with dates | operator checkpoint (attended) | `210-session.sh` production steps | — manual |
| OPS-04 / SC4 | The operator approves the runbook; the D-96 marker is absent | operator checkpoint + grep | `! grep -q '<marker>' <page>` | — manual |
| Phase gate | No E2E regression | full E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset` vs the last full run (today 1018) + 0 | ✅ |

### Sampling Rate
- **Per task commit:** the touched script's self-test or check; `bash -n` on every new bash file; `yarn test:unit:infra <file>` for vitest.
- **Per plan:** `yarn test:unit` (it needs the shared stack running: memory "Unit gate needs running stack"); `yarn lint:check` with its status read directly, never through a pipe; for the docs plan, the link check, the docs build and `yarn format:check`.
- **Phase gate:** the full E2E run, plus one CI evidence run that shows the new `sql-lint` step (memory: CI evidence channel; CI checks at phase end).

### Wave 0 Gaps
- [ ] `infra/scripts/check-contestant-access.sh` and its mutant red run.
- [ ] `posthog-read.test.ts` cases for `exception-count`, seen failing before the mode.
- [ ] The docs page (and its navigation hunk).
- [ ] `210-session-selftest.sh` with scenarios for every gate and refusal, including: unattended refusal of production steps; trap restore of maintenance; trap restore of the digest with and without a clean plan; `open_for_voters=false` recorded; a 403 from the client-error post; PostHog reading 0 and then 1 across polls.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (checks only) | The pre-launch checks read; no account is created on production. Test identities only on staging |
| V3 Session Management | no | — |
| V4 Access Control | yes | The command runs as `postgres` (owner, bypasses RLS) through the operator's own connection, and only on the project named. The database's RLS and RPC refusals are what enforce `contestantEditing`; the command never weakens them |
| V5 Input Validation | yes | Closed vocabulary for key and value; uuid cast of the project id; `\getenv`, not `-v`; post-write validation by the database's own readers |
| V6 Cryptography | no | — |
| V7 Error handling and logging | yes | The probe record carries no visitor data; no response body, key or token is printed by any script |
| V8 Data Protection | yes | Secrets only from the shell or the secrets file (parsed, never sourced), never printed or recorded; record and session directory outside the repository; production steps attended only |
| V14 Configuration | yes | Hosted settings untouched (single writer); no force-push; no hand apply during a run |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| The settings command run against the wrong project or database | Tampering | Project id required; the record names the ref the connection reaches (`current_setting` / host check); production steps attended only and gated on `--production-ref` |
| A silent no-op write mistaken for success | Tampering (integrity) | Read-back gate; isolated-instance check with mutant |
| A rollback to an image that is not the last good one | Tampering | ECR tag lookup; `/api/health` build read after the apply; restore digest recorded first |
| A secret in the record or terminal | Information disclosure | Header-on-stdin pattern (`mgmt`, `storage`); self-test `st_assert_no_secret` over every stream |
| The probe's client-error post abused as a log-flooding vector | DoS | The endpoint's bucket (60 burst, 1/s) is unchanged; the sitting posts one record |
| Unattended credentials reaching production | Elevation | Refusal under `--secrets-file`; the secrets file holds staging names only |

## Sources

### Primary (HIGH confidence)
- Codebase, read this session:
  - `packages/app-shared/src/settings/{dynamicSettings.type.ts,dynamicSettings.ts,contestantAppSettings.ts}`, `utils/mergeSettings.ts`, `data/schemas/storedSettings.schema.ts`, `storedCustomization.schema.ts`;
  - `apps/supabase/supabase/schema/{106-app-settings.sql,301-auth-functions.sql,302-rls.sql}`;
  - `infra/scripts/{bootstrap.sql,check-deployment-settings.sql,grant-project-admin.sql,check-bootstrap.sh,posthog-read.sh,posthog-read.test.ts,running-image-digest.sh,build-push-image.sh,probe-hosted.mjs,probe/expected.mjs}`;
  - `infra/modules/frontend-service/{service.tf,edge.tf,task-environment.json,variables.tf}`, `infra/modules/registry/README.md`, `infra/modules/supabase/function-secrets.tf`, `infra/README.md` (§ Scripts, § How a hand plan names the image, § Recovery, § Adding a deployment), `infra/bootstrap/deployments.auto.tfvars.json`, `infra/envs/staging/aws/{README.md,terraform.tfvars}`, `.github/workflows/deploy.yml`;
  - `apps/frontend/src/{routes/+layout.svelte,routes/+layout.ts,hooks.server.ts,routes/api/client-error/+server.ts,lib/server/clientErrors/*,lib/clientErrors/*,lib/server/http/sameOriginJson.ts,lib/server/analytics/providers/posthog.ts,lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts,lib/routes/route.ts,lib/analytics/pageviewRoutes.ts,lib/server/startup/requiredEnv.ts,lib/server/i18n/projectDefaultLocale.ts}`;
  - `apps/supabase/supabase/functions/identity-callback/{index.ts,serverCredential.test.ts}`; `tests/tests/specs/perm/perm-access-disable.spec.ts`, `tests/tests/specs/ops/client-error-reporting.spec.ts`;
  - `apps/docs/scripts/{generate-navigation-config.ts,validate-links.ts}`, `apps/docs/package.json`, the Operations, Deployment, authentication and publishers' guide pages.
- Local measurements: `jsonb_set` parent behaviour, the root-compare invariant, `private.*` helper calls and the `postgres` role flags on PostgreSQL 17.12 (`supabase_db_openvaa-local`, pure expressions and reads only); the app_settings rows and triggers of the local stack (read only); `git diff --stat` of `navigation.config.ts`; tool versions.
- Planning records: `207-session-1.sh`, `207-session-1-selftest.sh`, `207-session-1-guide.md`, `207-RESEARCH.md`, `207-VALIDATION.md`, `207-OPERATOR-DECISIONS.md`, `207-09-SUMMARY.md`; `189.1.2-sitting-selftest-lib.sh`; `185-16-rollout-alert-signal.md`; `188-11`, `188-12`, `188-13` evidence; `189-17-identity-callback-check.md`; `204-VERIFICATION.md`; the todo; STATE.md; ROADMAP.md § Phase 210.

### Secondary (MEDIUM confidence)
- PostHog docs on `$exception` events (`$exception_list` items with type/value/mechanism/stacktrace; a flat `$exception_types` in one guide; indexing inconsistent between pages), which is why the mode filters a top-level property instead:
  - [Issues and exceptions](https://posthog.com/docs/error-tracking/issues-and-exceptions)
  - [Querying exceptions (pocket guide)](https://posthog.com/learn/error-tracking/pocket-guide/querying-exceptions)
  - [Capture exceptions](https://posthog.com/docs/error-tracking/capture)
  - [Manual error tracking installation](https://posthog.com/docs/error-tracking/installation/manual)

### Tertiary (LOW confidence)
- SvelteKit load-rerun semantics for open tabs (A1); PostHog ingestion lag for `$exception` specifically (A2).

## Metadata

**Confidence breakdown:**
- Settings command: HIGH. Paths, storage, defaults, bootstrap shape and `jsonb_set` behaviour were read or measured.
- Rollback: HIGH for the mechanics; layer 2 has never been run on staging, which the sitting will show.
- Client error read: HIGH for the endpoint and the marker; MEDIUM for PostHog arrival (A2).
- Pre-launch checks: HIGH for what each check reads; MEDIUM for production reachability (A6).
- Pitfalls: HIGH. Findings 1–3 come from the code, not from inference.

**Research date:** 2026-12-08
**Valid until:** 2027-01-07 (30 days; re-read `207-09`'s evidence and the last full run on record before the checkpoint plan)
