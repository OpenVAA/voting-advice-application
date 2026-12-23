---
phase: 271-downstream-contract-and-seams
plan: 10
subsystem: tests (E2E wrapper, Playwright config), Admin protected load
tags: [downstream, fixture, e2e, scratch, seam-02, seam-03]
requires:
  - the downstream fixture (271-09)
provides:
  - "PLAYWRIGHT_DOWNSTREAM_FIXTURE in tests/scripts/e2e-run.sh: OPENVAA_INSTANCE_DIR on the dev server spawn, instance=fixture|repo in env-posture.txt"
  - "the opt-in scratch project scratch-downstream-fixture and its guard in tests/playwright.config.ts"
  - "tests/tests/specs/_scratch/README.md and downstream-fixture.scratch.spec.ts (9 tests)"
  - "the Admin protected universal load passes projectChoices on to page.data"
affects: [271-12, 274]
tech-stack:
  added: []
  patterns:
    - "an opt-in scratch project collected only under an environment variable and refused without named projects (the edge-host-mode guard form)"
key-files:
  created:
    - tests/tests/specs/_scratch/README.md
    - tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts
  modified:
    - tests/scripts/e2e-run.sh
    - tests/playwright.config.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/+layout.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.test.ts
decisions:
  - "Without PLAYWRIGHT_DOWNSTREAM_FIXTURE the wrapper starts the dev server with OPENVAA_INSTANCE_DIR unset, so instance=repo is true even when the caller's shell sets the variable"
  - "The axe tests call the shared core (toScanEntry + assertAxeScan) inside tests of their own, so their titles begin `downstream fixture: ` like the others"
  - "The spec builds the page's path as the literal /admin/ext/overview: buildRoute refuses the dispatcher's empty rest param"
  - "The admin's address prefix, e2e-scratch-downstream-fixture-, lives in the spec, not in INVITATION_ADDRESS_PREFIXES (a throwaway spec adds no helper outside its file); Phase 274 moves it there"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 6
---

# Phase 271 Plan 10: The downstream fixture's scratch E2E test Summary

**Status: Pending operator review.**

The downstream fixture is proven in a browser. It runs in its own throwaway project, `scratch-downstream-fixture`, which sits outside the canonical suite: there is no inventory row and no `E2E-EXPECTED.json` entry, and the default list is unchanged.

**To be integrated into the canonical suite at milestone close (Phase 274):** `tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts` (project `scratch-downstream-fixture`, 9 tests plus `data-setup-base` and `data-teardown-base`). At that point it is renamed out of `_scratch`, gets its inventory row and its `E2E-EXPECTED.json` decision, and its address prefix moves into `INVITATION_ADDRESS_PREFIXES`.

The run executes in the browser:

```bash
PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-downstream-fixture
```

The run found a real defect in the 271-04 seam, which is now fixed. The protected group's universal `+layout.ts` returned only `{ userData, gate }`, so the server load's `projectChoices` never reached `page.data`. As a result `AdminNav` never drew a downstream's `ProjectSelection`. 271-04's unit tests drove the server load and the nav separately, so neither saw the gap.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | The opt-in run and the scratch project | `206f1ba40` | `e2e-run.sh`, `playwright.config.ts`, `_scratch/README.md` |
| — | [Rule 1] The protected load passes `projectChoices` on | `cfef49d0f` | `(protected)/+layout.ts`, `layout.test.ts` |
| 2 | The scratch spec, red then green | `9f261c309` | `downstream-fixture.scratch.spec.ts` |

## Lists (Task 1)

- `cd tests && npx playwright test --list --grep-invert @probe`: **1199 tests in 167 files**. The 148 projects each equal `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json` (compared by script; its `total` is 1199), with no `scratch-` project. The count is unchanged after every commit. A bare `--list` gives 1202.
- The same command with `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` and no `--project` stops in the config with the guard's message, naming `--project scratch-downstream-fixture`.
- `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 npx playwright test --list --project scratch-downstream-fixture`: **11 tests in 3 files**: the 9 spec tests, `data-setup-base` and `data-teardown-base`. Playwright adds the teardown on its own (see Deviations).
- `yarn typecheck:tests`, `yarn eslint tests`, `bash -n tests/scripts/e2e-run.sh`: green.

## E2E runs (Task 2)

Before each run: `openvaa-stack-up` (once, after the host restarted). `.env`'s two keys already equalled `supabase status -o env` (checked by script, values not printed). `apps/supabase/supabase/functions/.env` existed. There was no foreign `e2e-run.sh`, `playwright` or `supabase db reset/test db` process, and the load was below 2.

| Run directory | Tree | Result | Exit | Void |
|---|---|---|---|---|
| `tests/e2e-runs/271-10-downstream-fixture-red` | planted control: `vite.adminExtension.ts` `currentScan` answering empty `pages`, `nav` and `projectSelection` | **8 failed, 3 passed** (`data-setup-base`, `data-teardown-base`, and test 7, whose 404 and asset do not depend on the registry) | 1 | no |
| `tests/e2e-runs/271-10-downstream-fixture` | plant reverted, before the fix | **1 failed, 10 passed**: test 5, `fixture-project-selection` not found in the menu | 1 | no |
| `tests/e2e-runs/271-10-downstream-fixture-2` | after `cfef49d0f` | **11 passed, 0 failed, 0 did not run** (55 s) | 0 | no |

- In the red run, test 1 failed by name: `the fixture navigation entry: is the app serving the downstream fixture?` (0 nav items with the text `Fixture overview`). All three runs record `instance=fixture` and `edge_mode=single`.
- The plant was reverted with `git checkout -- apps/frontend/vite.adminExtension.ts`, and `git diff --quiet` on that file is clean.
- The red test in the second run was traced to its root cause and fixed in a new commit (unit test red first: 1 failed / 24 passed, then 25/25). The green proof is a new run directory, not a re-run.
- **N for 271-12:** 11 (9 spec tests plus `data-setup-base` and `data-teardown-base`), in a separate opt-in run. The default suite count stays 1199.
- The plan's verify line names `tests/e2e-runs/271-10-downstream-fixture` as the green directory. That directory holds the red run before the fix, and the green run is `…-2`.

## What the spec checks

Titles begin `downstream fixture: `. The admin is made by `forceRegisterAdmin` (a project admin of the suite's project) under the prefix `e2e-scratch-downstream-fixture-`, and is removed and counted to 0 in `afterAll`.

1. The nav entry, found with the text from the fixture's `en.json`, opens `/admin/ext/overview` with the `en` title as its h1 and no failure banner.
2. The project rows' `data-project-id` set equals `get_user_projects`, called with the admin's access token (ACC-01), and the names are in name order.
3. `data-total` and the first five rows' project ids and kinds equal `admin_pending_tasks_across` (null filters, offset 0, limit 50), called the same way (ACC-04). The run does not record whether the base dataset's total was 0.
4. `/fi/admin/ext/overview` shows the Finnish h1 and the Finnish alt text. The suite project offers `fi`.
5. The menu's selection has exactly one link: the suite project, with `aria-current="true"`, `data-sveltekit-reload` and `href="/admin"` (single mode).
6. The `ping` form shows the answer. A signed-out POST to `/admin/ext/overview?/ping` from the app's own origin (so the CSRF check passes and the gate is what answers) is a redirect or a refusal, and the body holds no `pong`.
7. `/admin/ext/no-such-page` answers 404 when signed in, and `/ext/fixture-mark.svg` answers 200 with `image/svg+xml`.
8. Axe in light, and 9. axe in dark (a dark-created context with the dark-theme guard), both through the shared core with `fixture-projects-table` as the content anchor.

## Gates

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks.
- `yarn lint:check`: green, including the frontend svelte-check and `downstream_contract: 253 surface line(s) match`. No public module changed.
- `yarn format:check`: green.
- `yarn build`: 14/14 tasks. The client output holds no `ext.fixture`.
- Clean-up after the runs: the dev server with the overlay left the gitignored `apps/frontend/.instance/` and `ext.fixture` modules in the gitignored `src/lib/paraglide/` (8 files). `.instance/` was removed and `yarn workspace @openvaa/frontend paraglide:compile` was run without the variable, after which 0 files remained. A dev server started on the plain tree would also have recompiled them.

## Deviations from Plan

**1. [Rule 1 - Bug] `projectChoices` were dropped by the protected universal load** (`cfef49d0f`). The fix passes `projectChoices` on when the server data has them, `null` included, and adds nothing otherwise. The docblock says so, and the unit test covers the server, the browser and `null`. The file lies outside `files_modified`, and it is not one of the localized-branding hot files.

**2. The opt-in list also names `data-teardown-base`.** The acceptance line expects `scratch-downstream-fixture` and `data-setup-base` only. Playwright pulls in a setup project's `teardown` automatically, so this cannot be avoided without a separate setup of the spec's own, which the plan rules out.

**3. The `E2E-EXPECTED.json` path.** It is `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`, not `restack/` at the root. It was read only.

**4. Wrapper.** Without the variable, the dev server's subshell unsets `OPENVAA_INSTANCE_DIR`, so an inherited value cannot make a run serve another overlay while recording `instance=repo`. The usage error for the two opt-ins together exits 2 before anything starts, as the host-mode port check does.

## Known Stubs

None.

## Threat Flags

None. T-271-19 is covered by test 1's message in the red run and by `instance=fixture` in every run. T-271-20 is covered by the guard, the `_scratch/` directory and the unchanged list of 1199. T-271-21 is covered by test 6.

## For the operator

- The `projectChoices` fix is a product change found by the scratch test. Any downstream that ships `ProjectSelection.svelte` (none does today) would have had it never drawn.
- 271-12's full-suite run: the fix touches the Admin protected load, which every `admin-*` project drives. With no overlay, the server load answers no `projectChoices`, so the result is unchanged. The full run is the check.

## Self-Check: PASSED

- FOUND: `tests/tests/specs/_scratch/README.md`, `tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts`, and the run directories `271-10-downstream-fixture-red`, `271-10-downstream-fixture` and `271-10-downstream-fixture-2` (gitignored)
- FOUND: commits `206f1ba40`, `cfef49d0f`, `9f261c309`
