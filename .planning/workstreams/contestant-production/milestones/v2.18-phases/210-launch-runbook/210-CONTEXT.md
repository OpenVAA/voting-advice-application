# Phase 210: Launch Runbook - Context

**Gathered:** 2026-12-08
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase writes down how an operator opens, runs and closes the Contestant App for Nuorten vaalikone 2027 (deployment `nuorten-2027`, `https://nuortenvaalikone.openvaa.org`), and shows the procedure working once.

The agent work comes first:
- the runbook itself: opening the Contestant App, locking answers, re-opening, an incident (rollback, maintenance page), and the pre-launch auth checks;
- the commands the runbook names that do not exist yet (the settings change and its read-back, the `$exception` read in PostHog);
- the session script, dry-run locally with a self-test.

The operator's attended session is at the end. It covers:
- the rehearsal on staging: the maintenance page on and off, one rollback and its restore, and a client error seen in the hosted log and in PostHog;
- the pre-launch auth checks against the production project, read-only, with dated results;
- the operator's approval of the runbook as the launch procedure.

Requirement: OPS-04. Also in scope: the todo `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md` (`resolves_phase: 210`), Phase 204's deferred arrival check (the hosted log and PostHog), and the carried production checks of Phases 202 and 203 (STATE.md § Carried to later phases).

</domain>

<decisions>
## Implementation Decisions

The operator is away overnight (2026-12-08) and asked for planning to run without a discussion. The decisions below are the agent's conservative, easily reversible defaults, each with its alternatives. The operator may overrule any of them before execution. The planner may refine them within their intent.

### The runbook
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

### Incident and rollback
- **D-94: rollback, in three layers, with nothing new built.**
  1. A release whose tasks fail to start: the circuit breaker rolls back by itself (`infra/modules/frontend-service/service.tf`, `rollback = true`), rehearsed on staging 2026-11-13 (`infra/envs/staging/aws/README.md` Step 10, Operations § Rollback).
  2. A release that starts but misbehaves: a hand plan and apply of the deployment's AWS root with the image digest of the last good commit (the registry tags images by commit id; the hand-plan pattern of `infra/README.md` § How a hand plan names the image and `infra/scripts/running-image-digest.sh`). This returns the task definition to the previous image and changes nothing else. It reverts the frontend only, and only within the registry's `max_images` window (`infra/modules/registry/README.md`). It is never made while a deploy run waits or runs (`infra/README.md` § Recovery).
  3. Functions and migrations go forward only: a fixing (or reverting) commit pushed to `deploy/<key>` through the gated pipeline, never a force-push of the deploy branch.

  Overrulable. Alternatives: a revert commit through the pipeline as the only route (slower: a fresh build, the reviewer gates and the smoke run); building FUT-10, the automatic rollback on a failed smoke run (deployment workstream, deferred there); a CloudFront switch (there is no second origin to switch to).
- **D-95: the incident section's support steps use the Admin App tools of Phases 208, 208.1 and 209**: the contestant list and account fixes (`/admin/contestants`), act-as editing (208.1), and the Pending tasks queue (`/admin/pending-tasks`). Errors are read with the Logs Insights query of Operations § Client errors and, where the deployment forwards to PostHog, as `$exception` events (D-98). Scaling for a known peak links to Operations § Election-day scaling.

### The load limits (Phase 207)
- **D-96: the runbook's capacity section cites `phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md` as its source.** 207-09 has not run yet. The agent plans write the section with the command (`infra/scripts/load-check/candidate-load-check.sh`, `infra/scripts/load-check/README.md` § The candidate load test) and a marked fill-in for the figure, its bound, its date, its build and the D-83 peak assumptions. The closing plan fills it from the evidence file (or from session 2's, if LOAD-06 needs one), and the approval (SC4) is not asked while the marker is in the page. Overrulable.
  - Alternatives: hold Phase 210's planning until 207 closes; leave the figure out and link the evidence only.

### Pre-launch checks on the production project
- **D-97: on the production project, read-only checks only.** In the session, against the production project:
  - the conformance probe, `node infra/scripts/probe-hosted.mjs --root <downstream clone>/infra/envs/nuorten-2027/supabase` (OTP length, the keyless `401 refused` of `identity-callback`, the auth switches, the key state of Phase 196's DISC-4);
  - the todo's check 1: a POST to `identity-callback` with a wrong `x-identity-callback-secret` answers `401 {"result":"refused"}` (no write);
  - `infra/scripts/check-deployment-settings.sql` (read);
  - the carried reads: `projects.default_locale = 'fi'` (Phase 202), the `dynamic.appName` translation override present (Phase 203), and no `but this build's base locale is` line in the server log (STATE.md § Carried to later phases);
  - the D-91 `--check` read of the access settings, as the launch state.

  Run on staging in the same session, not on production: the todo's checks 2 and 3 (the secret unset on either side, a configuration change), check 4 (a bank sign-in completes; staging uses Idura's test environment, production would need a real person's bank identity and creates an account), and the shared per-address sign-in budget (it writes test accounts and drives the auth service into its rate limit). The probe's settings rows show that staging and production share the settings `infra/modules/supabase` writes. Overrulable.
  - Alternative: run checks 2–4 and the budget on the production project while it is not yet live, as the todo allows for checks 2 and 3.
  - Closing: the todo moves to `completed/` with the dated results, and the authentication page's § Known residuals (`apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md`) is updated with the budget result, as the todo asks. A shared budget is recorded, and its remedy (a trusted forwarded-address header, or a higher rate limit through Terraform) is a gap round if the operator wants it before launch, not part of this phase.

### The operator session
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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 210, § Operator touchpoints and § Contact with other workstreams.
- `.planning/workstreams/contestant-production/REQUIREMENTS.md`: OPS-04 (and OPS-03, whose hosted arrival is checked here).
- `.planning/workstreams/contestant-production/STATE.md` § Carried to later phases: the Phases 207/210 bullet (`projects.default_locale`, `BOOTSTRAP_DEFAULT_LOCALE`).
- `.planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`: the checks SC1 and SC3 cover.

### Settings
- `packages/app-shared/src/settings/dynamicSettings.type.ts` (`access`, `notifications`, `contestantApp`), `contestantAppSettings.ts` (`CONTESTANT_EDITING`).
- `apps/supabase/supabase/schema/106-app-settings.sql`, `302-rls.sql` (`admin_update_app_settings`, the `private.project_contestant_editing` conjuncts), `400-storage.sql`.
- `apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md` § `access`.
- `apps/frontend/src/routes/+layout.svelte`, `apps/frontend/src/lib/layouts/main/MaintenancePage.svelte`.
- `tests/tests/specs/perm/perm-access-disable.spec.ts`, `perm-closed-project.spec.ts`, `perm-candidate-editing/act-as-locks.spec.ts`.

### Deployment
- `infra/README.md` § The deploy pipeline, § How a hand plan names the image, § Recovery, § Adding a deployment.
- `apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md` § Election-day scaling, § Rollback, § Client errors.
- `infra/envs/staging/aws/README.md` Step 10 (the rehearsed circuit-breaker rollback) and § Election day.
- `infra/modules/frontend-service/service.tf`, `edge.tf`; `infra/modules/registry/README.md`.
- `infra/scripts/running-image-digest.sh`, `check-deployment-settings.sql`, `probe-hosted.mjs`, `posthog-read.sh`.
- `infra/bootstrap/deployments.auto.tfvars.json` (the `nuorten-2027` entry).
- `.github/workflows/deploy.yml`.

### Client errors (Phase 204)
- `phases/204-client-error-reporting/204-VERIFICATION.md` (the deferred arrival check), `apps/frontend/src/routes/api/client-error/+server.ts`, `apps/frontend/src/lib/server/clientErrors/`.

### Load (Phase 207)
- `phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md` (written by 207-09; the source of D-96), `207-CONTEXT.md` D-83 and D-85, `infra/scripts/load-check/README.md` § The candidate load test.
- `phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh`, `207-session-1-selftest.sh`, `207-session-1-guide.md`: the session-script form D-99 copies; `207-OPERATOR-DECISIONS.md` 207-08-B/C for its secrets and push rules.

### Admin tools
- `phases/208-admin-candidate-management/208-CONTEXT.md`, `phases/208.1-admin-act-as-in-the-contestant-app/208.1-CONTEXT.md`, `phases/209-admin-nomination-review-and-party-confirmation/209-CONTEXT.md`.

### Auth
- `apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md` § Known residuals.
- `apps/supabase/supabase/functions/identity-callback/index.ts`, `account-access/index.ts`.
- `.planning/workstreams/deployment/phases/189-documentation-and-closure/evidence/189-17-identity-callback-check.md`.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- The access settings and their database enforcement: `access.contestantApp`, `access.contestantEditing`, `access.underMaintenance`, all in `app_settings.settings`.
- `MaintenancePage` in the root layout.
- The circuit breaker, the hand plan by digest, `running-image-digest.sh`.
- `check-deployment-settings.sql` (a psql script run as `postgres` through the pooler, with exit statuses as its verdict): the shape of the D-91 command.
- `probe-hosted.mjs`, `posthog-read.sh`.
- `207-session-1.sh` and its self-test: the sitting-script form.

### Established Patterns
- Hosted Supabase settings change only through Terraform in `infra/modules/supabase`. App settings are project data, not hosted settings, and are written in the database.
- A staging target is named on the command line, and no secret value is ever printed or recorded.
- The deploy branch is never force-pushed (207-08-C).

### Integration Points
- `apps/docs/src/routes/(content)/developers-guide/deployment/` (the new page) and `apps/docs/src/lib/navigation.config.ts` (generated).
- `infra/scripts/` (the settings command, the PostHog mode) and their `*.test.ts` under `yarn test:unit:infra`.

</code_context>

<specifics>
## Specific Ideas

No specific requirements from the operator. The production checks' scope (D-97) and the maintenance mechanism (D-92) are the defaults most likely to be overruled.

</specifics>

<deferred>
## Deferred Ideas

- An edge-level static maintenance page served by CloudFront when the frontend is down (D-92).
- The maintenance page's poll-and-reload, `2026-11-28-maintenance-page-poll-and-reload.md` (D-93).
- FUT-10, the automatic rollback on a failed smoke run (deployment workstream).
- A Finnish version of the runbook for the instance's support staff.
- An Admin App toggle for the access settings (part of the settings editor, a Future Requirement).

</deferred>

---

*Phase: 210-launch-runbook*
*Context gathered: 2026-12-08*
