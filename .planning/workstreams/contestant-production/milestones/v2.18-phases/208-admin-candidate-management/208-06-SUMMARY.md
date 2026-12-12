---
phase: 208-admin-candidate-management
plan: 06
subsystem: edge-functions
tags: [supabase, edge-functions, deno, admin, contestant-admin, mail, audit]
requires:
  - 208-03 (contestant-admin contract, _shared callerAuthority / signInLink / mailTemplates / identityMask)
  - 208-04 (admin_contestant_page, admin_contestant_account, admin_identifier_reveal, admin_link_request, admin_address_change_check, admin_audit_record)
  - 208-05 (the contestant write path the covering run drives)
provides:
  - POST /functions/v1/contestant-admin (list, account, reveal, change-address, send-link, copy-link) behind the project.edit_entities gate
  - contestant-admin/operations.ts runContestantAdminOperation over ContestantAdminDeps (vitest-importable)
  - _shared/mailTemplates.ts ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES + renderAddressChangeNotice (seven locales, no link)
  - _shared/failureDetail.ts describeFailure + LogDetail (moved from account-access/linkIssue.ts)
  - cloud setup: openvaa-stack-up configures the local edge runtime as CI does
affects: [208-07, 208-08, 208-09, 208-10]
tech-stack:
  added: []
  patterns:
    - "Admin Edge gate: caller client with the user's token → getUser → callerMayOnProject(project.edit_entities) → isDeploymentProject → only then the service-role client; actor = verified user id"
    - "Operations never reject: a fixed { error: 'internal' } with a describeFailure-only log line"
key-files:
  created:
    - apps/supabase/supabase/functions/contestant-admin/index.ts
    - apps/supabase/supabase/functions/contestant-admin/deps.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
    - apps/supabase/supabase/functions/contestant-admin/flowConformance.test.ts
    - apps/supabase/supabase/functions/_shared/failureDetail.ts
    - apps/supabase/supabase/functions/_shared/failureDetail.test.ts
  modified:
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - .claude/cloud-environment/setup.sh
    - tests/tests/specs/perm/perm-organization-editing.spec.ts
decisions:
  - "No config.toml entry for contestant-admin: the gateway verifies the user JWT (verify_jwt default), as for send-email; assert:hosted-settings-parity stays green"
  - "Gate order copies send-email: OPTIONS, 405, body parse 400, Authorization 401, getUser 401, callerMayOnProject(project.edit_entities) 403, isDeploymentProject 400, then the service-role client; the actor passed to SQL is callerUser.id"
  - "copy-link returns the link once in the response body; the function stores and logs it nowhere"
  - "Address change: no session of the user is revoked; a pending self-service change is overridden by the admin update (proven in plan 10's E2E)"
  - "Notice mail: one text for both recipients, naming neither address; a project overrides only its app name (no accountAccess.* sentence override keys for it); wording joins Phase 206's native fi/sv review"
  - "describeFailure moved to _shared/failureDetail.ts (identical; both functions need it); account-access imports it from there"
  - "Link mail locale: the account's stored preferred_locale (auth admin getUserById) for an account link, the project default for an invitation link, else en. No projectDefaultLocale dep: mailSettings already carries defaultLocale"
  - "Account summary history limit 20 (SQL clamps 1..50)"
  - "An audit write that fails after updateUserById answers the internal error (the address change stands; a retry passes the check and records it)"
  - "The project-scoped-queries guard entry is plan 08's, where the frontend first invokes the function"
metrics:
  duration: "~115 min"
  completed: 2026-12-02
  tasks: 3
  files: 15
---

# Phase 208 Plan 06: contestant-admin Edge Function Summary

The Admin App now has one gated, audited and throttled privileged path for contestant accounts. `POST /functions/v1/contestant-admin` admits only a caller who holds `project.edit_entities` on the deployment's project, and only then makes a service-role client. It runs the six operations over plan 04's SQL, the auth admin API and the mail transport. The four invitation-code integration failures that 208-05 deferred turned out to be environmental and to predate the phase. The covering run is green: 874/874.

## Required first step: the four invitation-code integration failures

**Outcome: environmental and pre-existing, not caused by 208-03's module move. Fixed in the cloud setup script.**

- **Reproduced** with `CONTESTANT_WRITER_INTEGRATION_REQUIRED=1 yarn vitest run supabaseDataWriter.integration -t "invitation contract"`: the same 4 failures, `account-access check-code` / `code-sign-in` non-2xx, then `permission denied for function claim_invitations`.
- **Edge runtime log** (`docker logs supabase_edge_runtime_openvaa-local`): `account-access: PUBLIC_PROJECT_ID is not configured; nothing served {"code":"ERR_ENV_UNCONFIGURED"}`. The container's env held no `PUBLIC_PROJECT_ID`. After it was exported and the stack restarted, the next gate failed: `Missing required environment variable: FUNCTIONS_SECRET_KEY_NAME` (from `_shared/apiKeys.ts`), because the box had no `apps/supabase/supabase/functions/.env`.
- **Pre-phase check:** at `933ac44a0`, `config.toml` already had `[edge_runtime.secrets] PUBLIC_PROJECT_ID = "env(PUBLIC_PROJECT_ID)"`, account-access already had `requireEnv('PUBLIC_PROJECT_ID')`, and `_shared/apiKeys.ts` already had `requireEnv('FUNCTIONS_SECRET_KEY_NAME')`. Since then, the only commit touching `config.toml`, `apiKeys.ts`, `envConfig.ts` or `.env.example` is 208-03's, which added the optional `IDENTITY_MATCH_MASK` line. CI's `dev-seed-integration` job copies `functions/.env.example` to `functions/.env` and exports `PUBLIC_PROJECT_ID` before `supabase start`. The box's `openvaa-stack-up` did neither.
- **Proof:** I created `functions/.env` from its template (git-ignored) and restarted the stack with `PUBLIC_PROJECT_ID` exported. HEAD `93cd6c0cb`, with the moved `_shared` modules, then ran the integration file with **33/33 passed**.
- **Fix:** in `.claude/cloud-environment/setup.sh` (commit `a8f525e89`), the generated `openvaa-stack-up` now creates `functions/.env` from the template when it is absent and exports `PUBLIC_PROJECT_ID` (default project) before `yarn db:start`. The installed `/usr/local/bin/openvaa-stack-up` on this box is regenerated the next time the setup script runs; I did not edit it. `deferred-items.md` records the resolution. The E2E wrapper serves functions with its own `--env-file`, so E2E runs never depended on this.

## What was built

- **Task 1** (RED `19ecd7064`, GREEN `e10810f10`):
  - `contestant-admin/operations.ts`: `runContestantAdminOperation(request, actorId, deps)` over `ContestantAdminDeps`. It never rejects: an unexpected failure answers `{ error: 'internal' }` and logs a `describeFailure`-only line.
    - `list` calls `admin_contestant_page` with `p_limit = PAGE_SIZE`, `p_offset = (page-1)*PAGE_SIZE`, the filters under the SQL's keys, the mask and the locale.
    - `account` calls `admin_contestant_account` with a history limit of 20; a NULL answer is `not-found`.
    - `reveal` passes `{ value }` through, with the actor.
    - `change-address`: the check → `updateUserEmail` (`email_exists` → `taken`) → `admin_audit_record('address.change', ['email'])` → a notice to the old real address and one to the new, in `resolveMailLocale(preferred_locale, projectDefault)`. A failed notice answers `noticeFailed: true`.
    - `send-link` / `copy-link`: `admin_link_request` (`p_kind` `send`/`copy`). Minting happens only on an eligible answer: recovery, or a passwordless user and then a magiclink. Then `buildSignInLink({ app: 'contestant' })`, then the mail, or for copy-link the link once in the result. Any failure after the slot was taken calls `release` (`invitation_link_release`) and answers internal. Refusals, `privileged` included, pass through with no minting call.
  - `_shared/mailTemplates.ts`: `ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES` (da, en, et, fi, fr, lb, sv) and `renderAddressChangeNotice({ locale, settings })`, with no link, no address and the app name escaped in html.
  - `_shared/failureDetail.ts`: `describeFailure` and `LogDetail`, moved unchanged from `account-access/linkIssue.ts`. account-access (index, linkIssue, addressConfirmation) imports them from there.
  - Tests: 33 operations cases, among them the log-capture test, which asserts that no address, token hash, identifier, site URL, `@`, user id or entity id reaches any log call across six failure scenarios. Also the 11 notice cases and 3 `describeFailure` cases.
- **Task 2** (`a8f525e89`):
  - `contestant-admin/index.ts`: the gate in the decided order, fixed-literal errors by name (`CONTESTANT_ADMIN_ERROR_STATUS`), `runContestantAdminOperation(request, callerUser.id, …)`, and a catch that logs only `describeFailure`.
  - `deps.ts`: `createServiceClient`, the real deps copied from account-access's wiring (`accountLocale` reads `user_metadata.preferred_locale`), the SMTP transport, `resolveIdentityMask(Deno.env.get('IDENTITY_MATCH_MASK'))`, and the one logger.
  - `flowConformance.test.ts` (9 cases, in source text) pins:
    - the order OPTIONS → POST → `req.json()` → parse → `Authorization` → `getUser()` → `callerMayOnProject` → `isDeploymentProject` → `secretKey()` → run;
    - `'project.edit_entities'` through the caller client;
    - one `secretKey()`, in the handler;
    - `callerUser.id` as the actor;
    - no `requireEnv('IDENTITY_MATCH_MASK'`;
    - one `console.` call, in the logger;
    - fixed errors only;
    - `app: 'contestant'`.

    Planted control: moving `createServiceClient(…, secretKey())` above `getUser()` turned the order case red, and restoring it turned it green.
  - `setup.sh`: `contestant-admin` added to the warm loop, plus the edge-env fix above.

## Local probe (A3)

These ran after a `yarn db:stop` and `openvaa-stack-up` under the lock. The edge runtime fixes its function list (`SUPABASE_INTERNAL_FUNCTIONS_CONFIG`) when the stack starts, so a new function answers 404 until the stack restarts.
- `OPTIONS /functions/v1/contestant-admin` → **200**
- `POST` with the publishable key and no user token → **401** `{"error":"unauthenticated"}` (from the function), and the same with the publishable key as the bearer
- `POST` as a freshly created user with no grant → **403** `{"error":"forbidden"}`; a body without `entity_type` → **400** `{"error":"bad-request"}`. The user was deleted afterwards.

## Gates (commands as run)

- `yarn workspace @openvaa/supabase test:unit`: **41 files, 1540 tests passed** (1484 at the end of 208-03).
- `(cd apps/supabase/supabase/functions && yarn deno check .)`: clean, run with the workspace's pinned deno, as 208-03 recorded.
- `yarn assert:edge-function-env`: 0 violations. `yarn assert:hosted-settings-parity`: green.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0, with pre-existing warnings only.
- Comment-hygiene grep over `git diff 93cd6c0cb -- apps`: no output.
- `grep -c "app: 'contestant'" contestant-admin/operations.ts` = 1; `grep -c contestant-admin .claude/cloud-environment/setup.sh` = 1; `grep -c contestant-admin apps/supabase/supabase/config.toml` = 0.
- Writer integration file against the local stack: 33/33 (see above).

## E2E

- **Commit checks before the covering run:**
  - `git log --oneline 35b4ea1fb..HEAD -- packages/dev-seed/src/templates/e2e/base.ts` printed nothing.
  - `git log --oneline b9fde29bc..HEAD -- apps/supabase/supabase/functions/_shared apps/supabase/supabase/functions/account-access apps/supabase/supabase/functions/send-email` printed only `e10810f10` and `19ecd7064`, both this plan's.
- **First covering run, red:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-06-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'` at head `a8f525e89`, 20:34–21:01Z. Wrapper exit 1, no void marker. 3 failed, 384 did not run, 487 passed. All 3 failures were in `perm-organization-editing`: `profile: a name edited before a confirmation is refused by name` (timeout waiting for the loads re-read) and both themes of the `org-profile-name-refused` axe scan (`data-outcome` `failed`, expected `name-refused`). Root cause in 208-05's write path, below.
- **Targeted green:** `--project perm-organization-editing`, `tests/e2e-runs/208-06-perm-organization-editing`, head `fb35e9fb6`. Exit 0, **406 passed**, 0 failed, 0 did not run, no void marker.
- **Covering run, green:** the same command with `--run-dir tests/e2e-runs/208-06-perm-closed-project-2`, head `fb35e9fb6`, 21:24:50Z–22:15:39Z (playwright 50.2 min). Wrapper exit 0, **874 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run, no void marker. Migrations 00001..00015 were applied (`208-db-check.sh` exit 0).
- **Reconciliation against `merge-kit3-full` (872):** per-project counts from both logs, 136 projects now against 135. The only difference is `admin-contestants` 0 → 2 (208-02's named delta). 208-01, 03, 04, 05 and 06 add +0 each. 872 + 2 = 874.
- This plan adds no E2E test. The spec rewrite changes no count and no title.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking / environment] The local edge runtime was unconfigured**
- **Found during:** the required first step
- **Issue:** The box's `openvaa-stack-up` started Supabase without `functions/.env` and without `PUBLIC_PROJECT_ID`, so account-access answered every request with 500.
- **Fix:** `setup.sh` now creates the file and exports the variable, as CI does. The 208-05 deferred item is closed.
- **Commit:** `a8f525e89`

**2. [Rule 1 - Bug] `perm-organization-editing` asserted the pre-guard contract (208-05's path)**
- **Found during:** Task 3, first covering run
- **Issue:** The spec confirms the organization while its editor's name and colour edits are unsaved, then expects one save to answer `name-refused` with the colour stored. Under 208-05's row-version guard, which the operator accepted and locked (orchestrator resolution 2: "an admin confirming the entity refuses the contestant's next autosave once… the draft is kept… one action re-saves"), the confirmation is a write to the row. So that save, made over the earlier version, gets OV007 → `changed`: nothing is stored, the draft is kept and the entity is reloaded, and the page shows the `failed` message. No plan of the phase owned this spec.
- **Fix:** the test and the `org-profile-name-refused` scan now save once and expect `failed` (the current mapping of `changed`), then save again through the re-read and expect `name-refused`. The rest of the test is unchanged: the names are locked, the colour is stored after a reload. The behaviour asserted is the locked decision, and no assertion was relaxed.
- **Red/green:** the old form was red in `208-06-perm-closed-project`. The rewritten form is green in `208-06-perm-organization-editing` and in the covering run.
- **Commit:** `fb35e9fb6` (`fix(208-05)`)

**3. [Rule 2] `describeFailure` moved to `_shared/failureDetail.ts`**
- `operations.ts` needs it, and it is identical to account-access's, so it moved rather than being copied. account-access's three files changed only their import lines. `flowConformance` for account-access is unchanged and green.
- **Commit:** `e10810f10`

**4. Deps shape**
- `projectDefaultLocale` was dropped, because `mailSettings` already returns `defaultLocale`.
- `accountLocale(userId)` was added so an account's link mail goes in the recipient's locale. `admin_link_request` does not return it.
- `updateUserEmail` resolves `'email-exists'` instead of throwing, which maps to `taken`.
- `renderAddressChangeNotice` takes `{ locale, settings }`. The app name comes from `settings`, so there is no separate `appName` argument.

## Hand-offs

- **Plan 07:** the two steps of `perm-organization-editing.spec.ts` (`expectSaveMessage('failed')` after the confirmation) become the distinct `changed` state when plan 07 gives `changed` its own outcome. Update both places: the test at "a name edited before a confirmation" and `NAME_REFUSED_SCAN`.
- **Plan 08:** the project-scoped-queries guard entry for `contestant-admin`, and the frontend's validation of the `{ ok, result } | { ok: false, refused } | { error }` envelope.
- **Phase 206:** the address-change notice wording in fi and sv (and the other five locales) joins the native review.
- **Operator:** after the next run of the cloud setup script, `openvaa-stack-up` configures the edge runtime itself. Until then this box has `functions/.env` (created during the diagnosis) and needs `PUBLIC_PROJECT_ID` exported for a stack restart.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-208-25..30 are implemented as planned. The log-capture test and the flow-conformance pins cover T-208-25/26/27/28. Release on failure covers T-208-30, and the check-before-update order together with the `email_exists` mapping covers T-208-29.

## TDD Gate Compliance

Task 1: RED `19ecd7064` (module missing, 11 notice tests failing), then GREEN `e10810f10`.



## Self-Check: PASSED

- The created files exist: contestant-admin `index.ts`, `deps.ts`, `operations.ts`, `operations.test.ts` and `flowConformance.test.ts`, and `_shared/failureDetail.ts` with its test.
- Commits `19ecd7064`, `e10810f10`, `a8f525e89` and `fb35e9fb6` are present.
- The run dirs `tests/e2e-runs/208-06-perm-closed-project` (red), `208-06-perm-organization-editing` (green) and `208-06-perm-closed-project-2` (green, 874) are present.
