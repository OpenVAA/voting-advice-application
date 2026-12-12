# 210-07: the phase's full-suite run

- **HEAD of the run:** `c9e7db15060481fa41bd33e77240ab0749c98764` (`tests/e2e-runs/210-full-5/head`). That is
  210-07's two docs commits (`1d0c1ecec`, `ab2197aa6`) plus its fixture fix `c9e7db150`, which the runs below made
  necessary. `git status --porcelain -- apps/frontend apps/supabase packages tests infra` printed nothing at the
  start of the gates and of every run.
- **Date (UTC):** 2026-12-11. The wrapper started at 10:50:34Z and ended at 11:35:38Z: Playwright took 44.4 min on 6
  workers, and `caffeinate -dimsu` was held around the wrapper. The run was made on the operator's macOS
  workstation, not in a cloud session, while unrelated work kept the host's load average between 11 and 58.
- **Last full run on record before it:** `207-final-full-5`, 1018/1018 at `142a5c410` (2026-12-10). It is recorded
  in `207-15-SUMMARY.md` and its run directory is on this host. It is later than `206-full` (1018 at `d8666e2dd`),
  the baseline the plan named at planning, so the deltas are summed from it, as the plan's rule asks.
- **Expected: 1018** = `207-final-full-5` 1018 + 0. No plan of phase 210 adds, renames or removes a spec, a test or
  a project, and `c9e7db150` changes a fixture step, not a test. Two counts check this:
  - `git diff --name-only 142a5c410 ab2197aa6 -- tests` is empty.
  - `npx playwright test -c tests/playwright.config.ts --list` at `ab2197aa6` listed 1021 tests, 3 of them
    `_probes`, which the default run excludes. That leaves 1018.

```
GATES_HEAD=ab2197aa6fbfe31cc476551fe86390ce37013b45
GATES_TREE_CLEAN=yes (git status --porcelain -- apps/frontend apps/supabase packages tests infra: empty)
LISTED_TOTAL=1018
LISTED_PROBES=3
EXPECTED_TOTAL=1018
E2E_FULL_HEAD=c9e7db15060481fa41bd33e77240ab0749c98764
```

## Gates on the same tree

The gates ran in the background on `GATES_HEAD`, before any E2E run and never beside one. Each wrote its log and
exit status to files.

```
GATE_BUILD_EXIT=0
GATE_TEST_UNIT_EXIT=1
GATE_TEST_UNIT_PARTS_WITH_STACK_ENV_EXIT=0
GATE_LINT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=lint:check file=apps/docs/src/lib/navigation.config.ts
GATE_RED_KNOWN=typecheck:tests (the 11 Buffer/Uint8Array errors of deferred-items.md)
GATE_DOCS_BUILD_EXIT=0
GATE_VALIDATE_LINKS_EXIT=0
GATE_CONTESTANT_ACCESS_CHECK_EXIT=0
GATE_POSTHOG_READ_SELF_TEST_EXIT=0
GATE_SESSION_SELF_TEST_EXIT=0
GATE_FORMAT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=format:check file=frontend/.svelte-kit
GATE_COMMENT_HYGIENE_EXIT=0
NAV_COUNT=1
```

| Gate | Result |
|---|---|
| `yarn build` | exit 0, 14/14 tasks |
| `yarn test:unit` | exit 1. 25 of 27 turbo tasks succeeded, and the one failure is `@openvaa/dev-seed#test:unit`: `A local Supabase is answering on port 54321, but SUPABASE_URL is unset`. This checkout has no `SUPABASE_URL` in its environment, and turbo's strict env mode passes none. Run directly with the local stack's own URL and keys from `supabase status -o env` (no value printed), every part exited 0: `DEV_SEED_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/dev-seed test:unit` 1290 passed, `yarn assert:unit-coverage` 0, `yarn test:unit:tests` 536 passed, `yarn test:unit:infra` 968 passed |
| `yarn lint:check` | exit 1, red only from residue and the known `typecheck:tests` errors (see below) |
| `yarn workspace @openvaa/docs build` | exit 0 |
| `yarn workspace @openvaa/docs validate:links --check` | exit 0, `Total findings: 0` |
| `bash infra/scripts/check-contestant-access.sh` | exit 0, `contestant_access_check=pass` |
| `bash infra/scripts/posthog-read.sh --self-test` | exit 0, `self_test summary cases=21 failed=0` |
| `bash …/evidence/210-session-selftest.sh` | exit 0, `ALL 38 SCENARIOS PASSED (399 checks)` |
| `yarn format:check` | exit 1, red only from residue (see below). `prettier --check` on this plan's files exits 0 |
| `git show HEAD:apps/docs/src/lib/navigation.config.ts` | holds `/developers-guide/deployment/contestant-app-launch` once (`NAV_COUNT=1`) |

**`lint:check`.** The chain stops at its first red, so each part was run on its own:

- `turbo run lint --filter='!@openvaa/docs'` exited 0.
- In `apps/docs`, `eslint . --ignore-pattern src/lib/navigation.config.ts` exited 0. The docs lint fails only on
  `apps/docs/src/lib/navigation.config.ts`, with 208 `quotes` errors. That file is another agent's uncommitted
  change and is not staged.
- `eslint tests` exited 0.
- `typecheck` and all 24 `assert:*` scripts exited 0, including `assert:comment-hygiene` with 0 violations.
- `typecheck:tests` exited 2 with the same 11 `Buffer`/`Uint8Array` errors that `deferred-items.md` records, in
  `packages/dev-seed/src/writer.ts`, `relayProxy.fixture.ts`, `contestant-journey.spec.ts`, `mockOidcIssuer.ts`,
  `mockOidcIssuer.test.ts` and `tcpForward.test.ts`. No file of this phase is among them.

**`format:check`.** `prettier --check .` warned on 1639 files, all under the untracked root `frontend/.svelte-kit/`,
which belongs to no plan of this phase.

**The fixture commit.** `c9e7db150` came after the gates and touches only
`tests/tests/fixtures/contestant/authConfirmPage.fixture.ts` and `tests/tests/utils/mailedLink.test.ts`. For those
two files:

- `prettier --check` and `eslint` exited 0.
- `yarn test:unit:tests` passed 536 of 536.
- `yarn typecheck:tests` gave the same 11 known errors and no new one.
- `yarn assert:comment-hygiene` reported 0 violations.

## The runs

This checkout has no root `.env`. The wrapper reads `SUPABASE_SECRET_KEY` from the environment or from `.env`, and
the dev server takes its settings from the environment. As in `207-12-full-run.md`, a runner in the session
scratchpad supplied the documented environment without writing a `.env`:

- the 31 assignments of `.env.example`;
- `SUPABASE_SECRET_KEY`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `PUBLIC_SUPABASE_URL` from the local stack's
  `supabase status -o env`, with no value printed.

The runner then started the wrapper under `caffeinate -dimsu`. Before each start, no other E2E run or Playwright
process was running: the runner refuses to start beside one. Once, it waited for another agent's targeted run
(`voiceover-20261211-114538`) to finish.

1. `tests/e2e-runs/210-full` (HEAD `ab2197aa6`): wrapper exit 4 before any database preparation, with
   `SUPABASE_SECRET_KEY not in the environment or …/.env`. No spec ran. Kept.
2. `tests/e2e-runs/210-full-2` (HEAD `ab2197aa6`, 09:25Z to 09:43Z), with only the URL and the two keys exported:
   red, wrapper exit 1, no void marker, restore ok. 482 passed, 3 failed and 533 did not run.
   - `voter-pageview-only.spec.ts:72` failed with `no pageview reached the relay path /api/usage: the server must run
     with ANALYTICS_PROVIDER=log, as .env.example sets it`. The root cause is the run's environment, as in 207's
     `207-final-full-2`. The fix: the runner now gives the whole `.env.example` environment.
   - `invitation-landing.spec.ts:104` failed: the browser never left `/auth/confirm` after Continue. Run 4 diagnoses
     it.
   - `contestant-journey.spec.ts:351` timed out at 90 s after completing steps 1 to 21. Steps that take about 1 s on
     an idle host took 10 s here, while the host's load average stood at 25. Its attribution to load is a judgement,
     not a measurement. It passed in runs 3, 4 and 5.
   - The 533 did-not-run tests are the cascade of `voter-pageview-only`, a dependency of every perm project's chain.
   - Kept.
3. `tests/e2e-runs/210-full-3` (HEAD `ab2197aa6`, 09:46Z to 10:01Z), with the whole `.env.example` environment: red,
   wrapper exit 1, no void marker, restore ok. 489 passed, 1 failed and 528 did not run. The failure was
   `admin-contestants.spec.ts:1354` (act-as history): the contestant's own sign-in page never hydrated.
   - The trace shows 47 module requests of that browser context failing with `net::ERR_NETWORK_CHANGED` at
     09:56:15.42Z, and then `Failed to fetch dynamically imported module …/nodes/0.js`.
   - The unified log shows the host's Wi-Fi link flapping in that second: at 11:56:14.9 local, `configd` logged
     `Process interface link status active: en0`, and `mDNSResponder` logged `KEV_DL_LINK_ADDRESS_CHANGED` and
     `Network Configuration Change`.
   - Root cause: a host network change, which made Chromium abort the requests in flight. It was not the tree.
   - `invitation-landing` and `voter-pageview-only` passed in this run.
   - Kept.
4. `tests/e2e-runs/210-full-4` (HEAD `ab2197aa6`, 10:04Z to 10:47Z): red, wrapper exit 1, no void marker, restore
   ok. 991 passed, 1 failed and 26 did not run. The failure was `invitation-landing.spec.ts:104` again, now in two of
   the three runs that reached it, so it is a defect and not chance.
   - The trace shows Continue pressed 0.2 s after the confirm page was shown, while its modules were still loading.
   - The form posted natively: `POST /auth/confirm` answered 303, then `GET /contestant` answered 303, and the next
     hop, `GET /admin/contestants`, never got a response.
   - About 1.5 s after the press, Playwright logged `navigated to "…/auth/confirm?…"`. The hydrating page's router
     start had replaced the pending navigation, so the browser stayed on the confirm page with the link spent.
   - This diagnosis comes from the trace alone and was not reproduced in isolation.
   - The fix is `c9e7db150`. `pressContinue` now waits for the page's hydration (the post-navigation focus reset, as
     `helpers/navigation.ts` prescribes for a press that must be the application's own) before it presses.
   - The product side, a person pressing before hydration, is todo
     `2026-12-11-210-confirm-page-press-before-hydration.md` under decision 210-07-C.
   - Kept, and the whole suite was run again.
5. `tests/e2e-runs/210-full-5` (HEAD `c9e7db150`): green.

```bash
<scratchpad>/e2e3.sh tests/e2e-runs/210-full-5
#   = the .env.example environment + the local stack's URL and two keys, then:
#     caffeinate -dimsu tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full-5 --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/210-full-5
```

run-dir green: tests/e2e-runs/210-full-5

- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). There is no `VOID-host-suspend.txt` (`summary.void` is unset), and
  the heartbeat's largest lateness was 671 ms. Preflight: 1 success, 0 failures.
- **Restore:** `restore: ok`, ended 11:35:37Z.
- **Dev server:** port 5173, project `00000000-0000-0000-0000-0000000000e2`.
- **Totals (`e2e-evidence.mjs`):** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0.
- **`worktree-status.txt`:** 46 lines, all of them other agents' `apps/docs` residue (`navigation.config.ts` and the
  generated component pages) or the untracked root entries. Nothing is under `apps/frontend`, `apps/supabase`,
  `packages`, `tests` or `infra`.

## Reconciliation (from `summary.json` `byProject`)

| Project | `207-final-full-5` | Delta | Expected | Actual |
|---|---|---|---|---|
| **all 138 projects** | **1018** | **+0** | **1018** | **1018** |

No project's count moved: each of the 138 projects has the same `total` in `210-full-5` as in `207-final-full-5`,
and `passed` equals `total` for every one of them.

```
PROJECTS_MOVED=0
PROJECTS_NOT_ALL_PASSED=0
```

Titles: every listed test of the default run ran and passed, 1018 of 1018. No test was added, renamed or removed.

## The tree to deploy

`c9e7db150` changes only E2E fixture code and its unit test, which the frontend does not serve. Outside `.planning/`
and `apps/docs`, the served tree differs from `207-final-full-5`'s `142a5c410` in the operator's two UAT commits
`6e39f2e3d` (the terms-of-use checkbox lines stretch) and `7bc9c02d2` (the Bank ID sign-in is a ghost button), and in
`infra/scripts/load-check/measure-candidate-shape.mjs`. This run covers all three.
