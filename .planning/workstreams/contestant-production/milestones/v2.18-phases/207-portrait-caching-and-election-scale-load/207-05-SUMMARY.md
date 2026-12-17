---
phase: 207-portrait-caching-and-election-scale-load
plan: 05
subsystem: dev-seed
tags: [LOAD-05, dev-seed, load-test, accounts, teardown, staging-gate]
requires:
  - "207-04 (the load / load-served templates, the load_ prefix, portraits: false)"
provides:
  - "seed:teardown --project-id <uuid>: clears that project's prefixed rows and never reopens a project; a non-UUID value, or a non-local URL without it, is refused before connecting; runTeardown unchanged"
  - "packages/dev-seed/src/loadAccounts.ts: runEnsureProject, runCreate, runTeardown (paged), runDropProject, runVerifyClean, assertStagingTarget, parseStagingProjectRef, createLoadAccountsClient over the narrow LoadAccountsClient"
  - "yarn workspace @openvaa/dev-seed load-accounts <ensure-project|create|teardown|drop-project|verify-clean>: key=value output; staging-ref gate (--allow-remote + --confirm-ref = URL subdomain = tfvars project_ref); accounts file 0600 outside the repo"
affects: [207-02, 207-07, 207-08, 207-09]
tech-stack:
  added: []
  patterns:
    - "a CLI's refusals live in an exported pure resolve function (resolveLoadAccountsInvocation) so a case naming a hosted URL is tested in-process and never builds a client; subprocess cases run under the simulateRootEnv preload, which disables fetch"
key-files:
  created:
    - packages/dev-seed/src/loadAccounts.ts
    - packages/dev-seed/src/cli/load-accounts.ts
    - packages/dev-seed/src/cli/load-accounts-help.ts
    - packages/dev-seed/tests/loadAccounts.test.ts
    - packages/dev-seed/tests/cli/load-accounts.test.ts
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-05-local-integration.md
  modified:
    - packages/dev-seed/src/cli/teardown.ts
    - packages/dev-seed/src/cli/teardown-help.ts
    - packages/dev-seed/tests/cli/teardown.test.ts
    - packages/dev-seed/tests/cli/localityGuard.test.ts
    - packages/dev-seed/package.json
    - packages/dev-seed/README.md
decisions:
  - "207-05: seed:teardown takes --project-id (passed to SupabaseAdminClient); reopenProject only without it; a non-local URL without --project-id is refused, as seed does"
  - "207-05: the staging ref is read from infra/envs/staging/supabase/terraform.tfvars at run time; a hosted run needs --allow-remote and --confirm-ref equal to the URL subdomain and that ref; DEV_SEED_ALLOW_REMOTE is not honoured by load-accounts"
  - "207-05: account teardown lists every Auth user page by page (perPage 1000, until a short page) before deleting any"
  - "207-05: addresses <prefix><NNNN>@<domain>, prefix load-207-, domain example.org (openvaa.test refused); concurrency 4, max 8; a failed grant, terms row or link deletes that user and fails the run"
  - "207-05: create --offset <n> (default 0) picks candidates from that index in external-id order and numbers the addresses from it"
metrics:
  duration: "about 20 min"
  completed: 2026-12-06
  tasks: 3
  files: 12
---

# Phase 207 Plan 05: Load-test accounts and project-scoped teardown Summary

The load test's accounts and clean-up now exist and are proven end to end locally: `seed:teardown --project-id` clears one project without reopening it, and the new `load-accounts` CLI creates the load project, gives each `load_` candidate a confirmed account (editor grant, accepted terms, optional sign-in link token), pages through every Auth user to remove them, drops the project and reads back zero users, zero `load_` candidates and no project row. A hosted run is admitted only for the staging project, confirmed by its ref, which is read from the committed tfvars.

## Decisions recorded (from the plan)

- **Review blocker 1:** `--project-id` is added to the teardown CLI (passed to `SupabaseAdminClient`; `reopenProject` only when no `--project-id` is given). `drop-project` removes everything the cascade reaches; `verify-clean` reads back either way.
- **Review blocker 2:** the staging ref is read from `infra/envs/staging/supabase/terraform.tfvars` (`project_ref = "…"`) at run time, never hard-coded (`grep -c cofbsatfrdysyphajsky` on both source files: 0); `--confirm-ref` must equal it and the URL's subdomain.
- **Review blocker 3:** account teardown pages `auth.admin.listUsers({ page, perPage: 1000 })` until a short page, listing everyone before deleting anyone.
- **Account addresses:** `<prefix><NNNN>@<domain>`, prefix default `load-207-`, domain `--email-domain` (default `example.org`; `openvaa.test` refused). Concurrency 4 (max 8); each create is compensated (the user deleted again) if its grant, terms row or link token fails, no further account is started, and the run exits 1.
- **Accounts file** (JSON, mode 0600, `flag: 'wx'`, outside the repo): `{ projectId, electionId, constituencyId, questions: { opinion, infoLongText, info }, accounts: [{ email, entityId, tokenHash?, linkType? }] }`. No password is ever written; output lines are counts, ids and the file path only.

## Tasks

| Task | Commits | What |
|---|---|---|
| 1 | `f3a69473c` (red), `097fa018c` (green) | `resolveTeardownTarget` (UUID check, non-local needs `--project-id`, `reopenProject: projectId === undefined`), `createTeardownClient(options, projectId?)`, `'project-id'` parse option, docblock and help; locality-guard subprocess cases updated |
| 2 | `aec439c0b` (red), `aeea328b3` (green) | `src/loadAccounts.ts`, `src/cli/load-accounts.ts` (+ help), `"load-accounts"` script, README section "Load-test accounts" |
| 3 | `3a7ced7b5` | Local integration evidence |

## Red runs

Task 1, `yarn workspace @openvaa/dev-seed vitest run tests/cli/teardown.test.ts` → 7 failed | 29 passed (`resolveTeardownTarget is not a function`, `TEARDOWN_USAGE` lacked `--project-id`); `tests/cli/localityGuard.test.ts` → 8 failed | 16 passed (`ERR_PARSE_ARGS_UNKNOWN_OPTION` for `--project-id`). Green: 2 files, 60 passed.

Task 2, `vitest run tests/loadAccounts.test.ts tests/cli/load-accounts.test.ts` → both files failed (`Cannot find module '../src/loadAccounts'`, `'../../src/cli/load-accounts-help'`), including the multi-page teardown test (2,500 users over three pages of 1,000) and the non-staging-ref refusal test. Green: with the census and scoping gates, 4 files, 173 passed.

## Checks

| Check | Result |
|---|---|
| `yarn workspace @openvaa/dev-seed test:unit` | exit 0: 77 files, 1258 passed |
| `yarn workspace @openvaa/dev-seed typecheck` | exit 0 |
| `tests/serviceRoleClientCallSites.test.ts`, `tests/projectScopingGate.test.ts` | green (no `createClient(` in the new files; the client comes from `createServiceRoleClient`) |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| eslint, prettier on every touched file | clean |
| acceptance greps | `email_confirm: true` 1; `perPage` 4; `confirm-ref` 4 and `terraform.tfvars` 1 in the CLI; the staging ref 0 in both source files; `createClient(` 0; `"load-accounts"` 1; `verify-clean` in README 3; `project-id` in teardown-help 4; `'project-id'` in teardown.ts **2** (the parse option and the `values['project-id']` read; the plan expected 1) |
| local integration | see `evidence/207-05-local-integration.md`: `project_ensured=`, seed exit 0 with `Portraits uploaded: 0`, `accounts_created=20`, probe `200`, grants 20, terms 20, `accounts_removed=22`, seed teardown exit 0 (not reopened), `project_dropped=1`, `clean_users=0`, `clean_candidates=0`, `clean_project=0`, fake remote refused (exit 1) twice |
| evidence secret grep | `grep -cE "LOAD_CANDIDATE_PASSWORD=[^<$]|tokenHash\":"` → 0 |
| `git status --porcelain` after the run | empty (no accounts file in the repo) |

## E2E

No E2E run (plan text, phase convention). `teardown.ts` is imported by the E2E setup (`runTeardown`, `assertTeardownPrefix`, `ALLOWED_TEARDOWN_TABLES`); none of the three changed, and the E2E path never runs the CLI block. Browser proof is **pending 207-02**. Before its covering run, plan 02 records `git diff --stat aeea328b3 HEAD -- <this plan's files_modified>` (the last code commit of this plan is `aeea328b3`). Per-project test-count deltas against `209-full-2` (973) plus the phase 206 deltas (1016): **+0 everywhere**, no title changes. Cumulative for phase 207 so far: 207-01 +0, 207-06 +0, 207-03 +0, 207-04 +0, 207-05 +0.

## Deviations from Plan

1. **[Rule 3 - Blocking] `tests/cli/localityGuard.test.ts` updated** (not in `files_modified`; in Task 1's verify command). Its teardown cases drove a non-local URL with no project, which the new rule refuses before the guard; they now pass `--project-id`, and two cases were added (non-local without `--project-id`, non-UUID `--project-id`). Commits `f3a69473c`, `097fa018c`.
2. **`create --offset <n>`** added, as the plan allowed "only if needed": the second create (2 link-token accounts) must use the next candidates, because a candidate admits one editor. Addresses are numbered from the offset (`load-207-lk-0020@…`).
3. **Testable CLI resolve.** The plan named pure `run*` functions; the CLI's refusals also live in an exported `resolveLoadAccountsInvocation(argv, env, deps)` so the staging-URL cases (including the admitted one) are tested in-process without building a client. Subprocess cases use only a fake ref under the `simulateRootEnv.mjs` preload, which disables `fetch`.
4. **Extra refusals:** `ensure-project` also refuses the default and E2E project always (it would set `open_for_voters = true` on them); `--email-domain openvaa.test` is refused; `verify-clean` prints `clean_project=skipped` with `--served-project`.
5. **Acceptance grep `'project-id'` in teardown.ts is 2, not 1** (the option and its read); same shape as `cli/seed.ts`.
6. **README** was not changed in Task 3: the documented sequence ran as written.

## Notes for later plans

- **207-02:** diff-stat base `aeea328b3` for this plan's files. The E2E-facing exports of `teardown.ts` are unchanged.
- **207-07 (dry run):** the local sequence is the README's "Load-test accounts" block; with a scratch template of N candidates, `create --count N`. Accounts file shape as above; `questions.opinion` is in display order (20), `infoLongText` the biography, `info` the motto. `--link-tokens` gives `linkType: 'magiclink'`, which `/auth/confirm` accepts.
- **207-08/09 (staging):** every `load-accounts` call needs `--allow-remote --confirm-ref <ref from tfvars>` and `--project-id`; `yarn db:seed` and `db:seed:teardown` need `--allow-remote --project-id`. `ensure-project` attaches a new project to account `00000000-0000-0000-0000-000000000001` (dev-seed's `ensureProject`); whether that row exists on hosted staging was not checked here (no hosted access): if `ensure-project` fails there on the account foreign key, that is the cause. This is also the T-207-11 surface (account-scope grants on that account reach the load project; accepted, the project is dropped after the run).
- Account creation runs at concurrency 4; at that rate 5,000 local creates would take minutes; the session should probe one create first (RESEARCH A4), as planned.
- LOAD-05 is left unchecked in REQUIREMENTS.md, as 207-01, 06, 03 and 04 left it: the load test itself is measured in 07–09.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. T-207-07 (staging-only gate, tested with a non-staging `*.supabase.co`), T-207-07c (`--project-id` disables reopen, tested), T-207-08 (paged teardown, multi-page test; verify-clean zero gate, shown locally), T-207-09 (password only from the environment; file 0600 outside the repo; output counts only; tests assert neither key nor password is printed) and T-207-10 (only `createServiceRoleClient`; census green) are mitigated. T-207-11 accepted, noted above.

## Self-Check: PASSED

All five commits (`f3a69473c`, `097fa018c`, `aec439c0b`, `aeea328b3`, `3a7ced7b5`) and all six created files exist.
