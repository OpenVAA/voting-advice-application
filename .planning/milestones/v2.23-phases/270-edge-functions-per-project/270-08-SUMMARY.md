---
phase: 270-edge-functions-per-project
plan: 08
subsystem: E2E harness (wrapper, Playwright config, ops spec)
tags: [e2e, edge-functions, multi-tenant, host-mode, mailpit, obs]
requires: [270-07]
provides:
  - tests/tests/utils/edgeEnvFile.ts — edgeEnvLines(input), the Edge file's lines, imported by the wrapper's generator; default list pinned line by line
  - e2e-run.sh opt-in PLAYWRIGHT_EDGE_HOST_MODE (FRONTEND_PORT=5173 only), edge_mode in env-posture.txt, E2E_EDGE_LOG for every run, the test-only helper installed under the opt-in and dropped at its teardown and at the start of every other run
  - apps/supabase/supabase/tests/fixtures/edge-host-mode.psql — public.test_project_primary_host_set(uuid, text), service role only
  - the standalone project edge-host-mode (6 tests), collected only under the variable, refused without --project
affects: [270-09, 270-10]
tech-stack:
  added: []
  patterns:
    - "the functions' mode checked by their own answers: host mode refuses the suite's project and serves a project with a verified primary host; single mode the reverse"
    - "the edge log judged from the byte offset at the spec's start"
key-files:
  created:
    - tests/tests/utils/edgeEnvFile.ts
    - tests/tests/utils/edgeEnvFile.test.ts
    - tests/tests/utils/e2eRunEdgeHostMode.test.ts
    - apps/supabase/supabase/tests/fixtures/edge-host-mode.psql
    - tests/tests/specs/ops/edge-host-mode.spec.ts
  modified:
    - tests/scripts/e2e-run.sh
    - tests/playwright.config.ts
    - tests/README.md
decisions:
  - "Operator round at its stars; Q10 ★ (the standalone opt-in project), Q8 ★ (a) confirmed (test 1b asserts the central origin). No stop item."
  - "The planted control removes PROJECT_RESOLUTION from edgeEnvFile.ts, where the wrapper's Edge file lines now live, not from the wrapper itself."
  - "The mode assertion is behavioural (check-code for the suite's project and for A), so a single-mode Edge file fails it by name."
  - "A failed teardown drop warns and does not change the status; the next run without the variable drops the helper."
metrics:
  duration: ~45 min
  completed: 2026-12-17
---

# Phase 270 Plan 08: the edge host-mode E2E run Summary

An opt-in wrapper run, `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh … --project edge-host-mode`, serves the Edge Functions in host mode, and its new project shows them serving two projects as themselves. Each project's Contestant App recovery link is on its own origin, and each mail carries its own From name and Reply-To in Mailpit. A's Admin App link is on the central origin `http://admin.localhost:5173/` with `next=%2Fadmin`. A project without a verified primary host is refused by both functions. The edge log holds a `mail` line of each function for each project under its own id. The default run's Edge file is unchanged, pinned line by line on the extracted generator.

## Operator round

No box changed. Q10 ★ (standalone opt-in project) and Q8 ★ (a), which the operator confirmed, are applied. No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The wrapper's opt-in and the test-only helper | `9cf81f331` | `tests/scripts/e2e-run.sh`, `tests/tests/utils/edgeEnvFile.ts` (new), `edgeEnvFile.test.ts` (new), `e2eRunEdgeHostMode.test.ts` (new), `apps/supabase/supabase/tests/fixtures/edge-host-mode.psql` (new), `tests/README.md` |
| 2 | The standalone project and its spec, red then green | `0fd583137` | `tests/playwright.config.ts`, `tests/tests/specs/ops/edge-host-mode.spec.ts` (new) |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What changed

**Wrapper (`tests/scripts/e2e-run.sh`)**
- The inline generator writes `edgeEnvLines(…).join("\n") + "\n"`. It passes `edgeHostMode` from `PLAYWRIGHT_EDGE_HOST_MODE` and `adminOrigin` as `http://admin.localhost:$FRONTEND_PORT`.
  - Without the variable the lines are exactly the previous 13, in the previous order.
  - With it, the same 13 lines are followed by `PROJECT_RESOLUTION=host`, `ADMIN_ORIGIN=…` and the template's `MAIL_REPLY_TO` line.
- With the variable set and `FRONTEND_PORT` other than 5173, the wrapper exits 2 with a message naming both. This happens before the run directory is made.
- `env-posture.txt` records `edge_mode=host|single`.
- After the witness, the wrapper runs psql through the host `psql`, or the database container when there is none. Output goes to `edge-host-mode.log`.
  - Under the variable it installs `edge-host-mode.psql`.
  - Without it, it runs `DROP FUNCTION IF EXISTS public.test_project_primary_host_set (uuid, text); NOTIFY pgrst, 'reload schema';`.
  - The opt-in run's teardown runs the same drop before the stack restore.
- Every run's Playwright gets `E2E_EDGE_LOG="$RUN_DIR/idp-functions.log"`.
- The header documents the variable, the port rule, the helper's install and drop, and `E2E_EDGE_LOG`.

**Fixture (`edge-host-mode.psql`)**: as specified in the plan's interfaces block. Its header says when it is installed and dropped, and why a definer helper is needed: `verified_at` is in no column grant, and the service role reads `project_domains` but does not write it.

**Config**
- An `EDGE-HOST-MODE GUARD`, the twin of the standalone-analytics guard, refuses `PLAYWRIGHT_EDGE_HOST_MODE` without named projects or with a wildcard. The refusal was checked: `Error: PLAYWRIGHT_EDGE_HOST_MODE is set, but the command line does not name its projects …`.
- `EDGE_HOST_MODE_PROJECTS` holds `edge-host-mode`: `testDir ./tests/specs/ops`, `testMatch /edge-host-mode\.spec\.ts$/`, `fullyParallel: false`, no dependencies, no stored session.
- The opt-in docblock gains the project.

**Spec (`tests/tests/specs/ops/edge-host-mode.spec.ts`)**, serial, 6 tests:
- **beforeAll**
  - Creates projects A, B and C with fixed ids `…270a01/02/03` under the default account, each with an `app_settings` row. A's row carries `mail.senderName = 'Edge Host A'` and `admin.email = 'edge-host-mode-contact-a@test.openvaa.local'`.
  - Gives A and B a host through `test_project_primary_host_set`: `e2e-270-a.localhost` and `e2e-270-b.localhost`.
  - Per project, creates an admin (`forceRegisterAdmin`) and a candidate's editor with a password (`forceRegisterUser` plus `createCandidateEditedBy`), through a `SupabaseAdminClient` scoped to that project. Addresses use the prefix `edge-host-mode-` and a run tag.
- **afterAll** removes the users under the prefix, then the three projects, and asserts that 0 users and 0 projects are left.
- **Tests**
  - **Mode and port:** `FRONTEND_PORT` is 5173, and the suite's own project has no host. `check-code` answers 400 `bad-request` for the suite's project and 200 `unknown` for A. The assertion message names the opt-in command.
  - **Contestant App recovery for A and B:** the confirm link starts with `http://e2e-270-{a,b}.localhost:5173/` and has no `next`. Mailpit `GET /api/v1/message/<id>` gives:
    - A: `From.Name` `Edge Host A`, `From.Address` `SMTP_FROM`, `ReplyTo` `[contact-a]`;
    - B: `From.Name` empty, `ReplyTo` `[MAIL_REPLY_TO]`.
  - **Admin App recovery of A's admin:** the link starts with `http://admin.localhost:5173/` and not with A's host, and holds `next=%2Fadmin`. The From name and Reply-To are A's.
  - **Bulk mail:** `send-email` by each admin to the project's candidate answers 200 with `sent: 1`, and the headers are as above.
  - **C refused:** `check-code` and `request-recovery` answer 400 `{"error":"bad-request"}`. `send-email` by C's admin answers 400 `{"error":"Invalid project_id"}`.
  - **Edge log:**
    - A `sent` `mail` line exists for `account-access` and for `send-email`, for each of A and B.
    - Every `account-access`/`send-email` line written since the spec started that names a project names A, B or the E2E project.
    - The whole log contains none of the six user addresses and not A's contact.

The shared `emailBucket.fixture.ts` is unchanged; the spec reads Mailpit's message API by the `id` an `EmailRecord` carries.

## Red first

- **Task 1:** both new test files were written first.
  - `edgeEnvFile.test.ts` failed at load: the module did not exist.
  - `e2eRunEdgeHostMode.test.ts`: "refuses the opt-in on a frontend port other than 5173…" failed. With no refusal, the wrapper started a real run and was killed by the 30 s test timeout; no wrapper, Playwright or function-server process was left and every stack container was still running afterwards. "documents the opt-in in the usage block" also failed.
  - After the change: 7/7.
- **Task 2:** the planted control was a scratch edit of `edgeEnvFile.ts` that commented out `'PROJECT_RESOLUTION=host'`. The wrapper's Edge file lines live there now, so this was the plan's "wrapper leaves `PROJECT_RESOLUTION` out".
  - `tests/e2e-runs/270-08-edge-host-red` exited 1, not void, `edge_mode=host`.
  - The mode test failed by name with "the functions run in host mode: run this spec with FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 …". The functions served the suite's project (200 `unknown`) and refused A (400 `bad-request`).
  - The other 5 tests did not run (serial).
  - The helper was installed and dropped at teardown, and `pg_proc` answered 0 afterwards.
  - The plant was reverted with `git checkout -- tests/tests/utils/edgeEnvFile.ts` and never committed.

## E2E runs

| Run dir | Tree | Exit | Void | expected / unexpected / skipped / flaky | edge_mode | Helper |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/270-08-edge-host-red` | `9cf81f331` + spec + planted control | 1 | no | 0 / 1 / 5 did not run / 0 | host | installed, dropped at teardown |
| `tests/e2e-runs/270-08-edge-host-iter-01` | `9cf81f331` + spec (uncommitted) | 0 | no | 6 / 0 / 0 / 0 | host | installed, dropped at teardown |
| **`tests/e2e-runs/270-08-edge-host-mode`** (evidence, after the last code commit) | `0fd583137`, clean tree | 0 | no | **6 / 0 / 0 / 0** | host | installed, dropped at teardown; `restore: ok` |

- **Baseline for 270-10:** the `edge-host-mode` project has **6** tests:
  - `runs with the functions in host mode, on port 5173`
  - `mails each project’s Contestant App link on its own origin, as itself`
  - `mails an Admin App link on the central origin`
  - `sends each project’s bulk mail as itself`
  - `refuses a project without a verified primary host`
  - `logs each project’s mail under its own id`
- The evidence run's log holds the mail lines in the 270-04 form, for example `2026-12-17T22:10:20.007640951Z [Error] {"fn":"account-access","msg":"mail","project":"00000000-0000-0000-0000-000000270a01","event":"mail","mail":"recovery","locale":"en","outcome":"sent"}`. It holds one line each for `recovery` (A, B), `adminRecovery` (A) and `bulk` (A, B).
- **Helper absent (W7):** `select count(*) from pg_proc where proname = 'test_project_primary_host_set'` answered 0 after each opt-in run.
  - I also exercised the single-mode start-of-run drop directly: install the fixture (count 1), then pipe the wrapper's own `EDGE_HELPER_DROP` string through psql (count 0).
  - None of the spec's projects were left: count 0.
- **Default run unaffected:** `npx playwright test --list --config tests/playwright.config.ts | grep -c edge-host-mode` printed `0`. The default Edge file is unit-pinned, and no shared spec or fixture changed, so the default count stays 1177 (`restack/E2E-EXPECTED.json`), delta 0.
- **`invitation-contract` run skipped**, per the operator ruling of 2026-12-17 and the orchestrator's instruction. Its purposes were covered otherwise:
  - the default Edge file is pinned by `edgeEnvFile.test.ts`;
  - the helper's absence was checked in `pg_proc` directly;
  - the single-mode start-of-run drop was exercised by its exact SQL.
  - The single-mode run's `edge_mode=single` and its start-of-run drop line will first appear in 270-10's `270-full` run directory.

## Verification

- Before each commit:
  - `yarn test:unit:tests`: 34 files, 628 tests.
  - `yarn lint:check`, which includes `eslint tests`, `typecheck:tests` and `yarn typecheck`: exit 0.
  - `yarn format:check`: exit 0.
- `bash -n tests/scripts/e2e-run.sh`: ok. The plan's greps for `PLAYWRIGHT_EDGE_HOST_MODE` and `DROP FUNCTION IF EXISTS public.test_project_primary_host_set` both match.
- The fixture was applied twice (idempotent) and dropped against the local database before the runs.
- `.env`'s publishable and secret keys equal `supabase status -o env`'s. They were compared without printing.

## Deviations from Plan

### Pending operator review

1. **The planted control edits `edgeEnvFile.ts`, not `e2e-run.sh`.** Task 1 moved the Edge file's lines into that module, so it is where `PROJECT_RESOLUTION` is written. The effect is the plan's: the opt-in run's Edge file lacks the line.
2. **The mode check is behavioural.** "The first test asserts the run is in host mode" is met by the functions' own answers: host mode refuses the suite's project and serves A. Reading the variable would not have caught the planted fault. The test also asserts `FRONTEND_PORT=5173` and that the suite's project has no host.
3. **The `invitation-contract` evidence run was not made.** The operator's ruling of 2026-12-17 and the orchestrator's instruction excluded it; its checks were made as listed under E2E runs.
4. **A failed teardown drop warns; it does not change the exit status.** The next run without the variable drops the helper anyway. Making it a status-9 failure is a one-line change if the operator prefers.
5. **`tests/README.md` also gained a row in the Opt-in table**, beside the plan's subsection.
6. **The spec builds candidates through `SupabaseAdminClient` instances scoped to each spec project** (`new SupabaseAdminClient(undefined, undefined, id)`). The editors are registered with `acceptTermsOfUse: false`: no spec project has terms, and the recovery and bulk mails do not need an acceptance.
7. **Other instructions from the orchestrator.** Each commit was pushed, and STATE and ROADMAP were updated by hand.

## Known Stubs

None.

## Threat Flags

None beyond the register.
- **T-270-23:** the helper is installed only by the wrapper under the opt-in, into the local stack, and is executable by the service role only. It lives in no migration or schema file. It is dropped at the opt-in teardown and at every other run's start, and `pg_proc` answered 0 after the runs.
- **T-270-24:** `edge_mode` is recorded in `env-posture.txt`, and the config guard and the port refusal are tested.
- **T-270-25:** test 4 asserts that no test address and not the contact appears in the log.

## Self-Check: PASSED

- The five created files exist.
- Commits `9cf81f331` and `0fd583137` are on `origin/feat/multi-tenant-foundations`.
- `tests/e2e-runs/270-08-edge-host-mode/results.json` reads expected 6, unexpected 0, skipped 0, flaky 0.
