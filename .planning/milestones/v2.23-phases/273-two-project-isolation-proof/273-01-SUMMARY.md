---
phase: 273-two-project-isolation-proof
plan: 01
subsystem: e2e-harness
tags: [preflight, host-mode, multi-tenant, e2e, RES-05]
requires: []
provides:
  - "assertServedProjectByHost (tests/tests/support/servedProject.ts): database-mapping, served checkout, served-project, resolution-by-host"
  - "assertServedProject moved to servedProject.ts (body identical but for `export`)"
  - "plants W1-single-mode-spawn, W2-other-project, W3-unmapped"
affects: [273-02, 273-03, 273-04, 273-05, 273-06]
tech-stack:
  added: []
  patterns: ["pure injectable preflight check, global setup as thin I/O adapter", "wrapper plants as committed patch files"]
key-files:
  created:
    - tests/tests/utils/servedProject.test.ts
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/W1-single-mode-spawn.patch
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/W2-other-project.patch
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/W3-unmapped.patch
  modified:
    - tests/tests/support/servedProject.ts
    - tests/global-setup.ts
    - tests/README.md
    - apps/docs/src/routes/(content)/developers-guide/development/testing/+page.md
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/273-OPERATOR-ROUND.md
decisions:
  - "In a host-mode run the database mapping (H1) is read before the served-checkout clause, which the host-mode gate runs through an injected `servedCheckout`; then H2 and H3. Single mode keeps assertServedApp then assertServedProject."
metrics:
  started: 2026-12-21T10:18:06Z
  completed: 2026-12-21T10:56:00Z
  duration: ~38 min
  tasks: 3
  commits: 4
---

# Phase 273 Plan 01: The host-mode preflight Summary

In a host-mode run, global setup now proves that the host decides the project. It checks that `project_for_host` maps `e2e.localhost` to the suite project, runs the checkout clause, checks that the tenant host serves the suite project, and checks that a fresh `preflight-<hex>.localhost` host and `admin.localhost/` each answer a bare 404. Any failure aborts under `E2E PREFLIGHT FAILED` and names the check, the host, the observed id, the expected id and the database's answer. Single mode behaves as before. W1, W2 and W3 were each seen at wrapper status 6 on a real server, and the host-mode and single-mode runs were both green.

Operator round: every answer is recorded under "Answers applied" in `273-OPERATOR-ROUND.md`. S1–S3 were locked. No other box was ticked, so every ★ applies and no stop item was raised.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `818f925c7` | test(273-01): the served-project checks of both modes, host mode proving resolution by host |
| 2 | `3ced4260c` | test(273-01): global setup proves resolution by host in a host-mode run |
| 3 (fix, Rule 1) | `d4ea4061b` | test(273-01): the host-mode gate reads the database mapping before the served checkout |
| 3 | `17e926fcf` | test(273-01): the preflight's aborts seen on a real server |

## Task 1: the checks, unit-first

- **Red first.** `yarn test:unit:tests servedProject` failed 16 of 16 tests. The cause in every case was `TypeError: assertServedProject is not a function` or `assertServedProjectByHost is not a function`, because the exports were missing. The log is at `/tmp/claude-0/s/153270912476/scratchpad/task1-red.log`, which is session-local.
- **Green.** After the move and the new function, the file passes 16 of 16. Together with `preflight` and `servedLocales`, 37 of 37 pass.
- **Planted control** (the function returns before H3). The copy was saved to the scratchpad, planted, run, copied back and confirmed with `cmp`. Four tests went red, then all were green again:
  - `assertServedProjectByHost > fails at resolution by host when a host no project holds serves the project (a single-mode server)`
  - `assertServedProjectByHost > fails at resolution by host when the central host serves a page`
  - `… > asks the tenant host following redirects and both hosts no project holds without`
  - `… > uses the fresh label verbatim on the base URL port`
- **Body check of the move.** The plan's `diff` of the two function bodies shows only the signature line, `async function` against `export async function`, so `grep -c '^[<>]'` = 2. The TSDoc block was also diffed and is identical.
- **Pins.** The single-mode remedy lines are pinned as literals in the test. Inside the host-mode function body, `PUBLIC_PROJECT_ID` occurs 0 times. `resolution-by-host` is present at `servedProject.ts` lines 95 and 181 (before the fix commit).

## Task 2: global setup and the docs

- `git diff 94e4919e2 -- tests/global-setup.ts` contains only these changes:
  - the import lines;
  - the deleted local `assertServedProject` with its TSDoc;
  - the header sentence on the host-mode branch;
  - the `if (E2E_FRONTEND_HOST_MODE) { … } else { assertServedApp; assertServedProject }` branch;
  - one module-local helper, `projectForHost`, which is the PostgREST `rpc/project_for_host` call with the publishable key and throws on a non-2xx answer.
- The single branch calls `assertServedApp({ baseURL, repoRoot, deadlineMs })` and then `assertServedProject({ baseURL, expectedProjectId: resolveE2eProjectId() })`, with the same arguments, order and strings as before.
- The default `--list --grep-invert @probe` gives `Total: 1199 tests in 167 files`, with no `scratch-` project in it.
- `yarn test:unit`, `yarn lint:check` (which includes both typechecks), `yarn format:check` and the docs build were green before every commit.
- `tests/README.md` § Preflight has a new paragraph, "In a host-mode run", covering the three checks, the failure fields, the success line, and that single mode is unchanged. § The frontend in host mode now points to that paragraph. The docs testing page gained one sentence.
- `git diff --quiet 94e4919e2 -- CLAUDE.md` holds.

## Task 3: the runs

Before W2 I checked A6 with psql: `project_domains` has no row for `…0001` (count 0). The pre-run `tenant_zone` was `NULL`.

| # | Run dir (`tests/e2e-runs/…`) | Plant | wrapper-exit / exit | preflight fail / ok | `check` | observed / expected / database answer | Tests started |
|---|---|---|---|---|---|---|---|
| 1 | `273-01-w1-single-spawn-red` | W1 | 6 / 1 | 1 / 1 | `resolution-by-host` (host `preflight-57ddb47b.localhost`) | `…00e2` / `(none: a 404) on this host; this suite seeds …00e2` / `…00e2` | 0 |
| 2 | `273-01-w2-other-project-red` | W2 | 6 / 1 | 1 / 1 | `database-mapping` | `…0001` / `…00e2` / `…0001` | 0 |
| 3 | `273-01-w3-unmapped-red` | W3 | 6 / 1 | 1 / **0** | **checkout clause** ("nothing answered 2xx on port 5173 within 30s — last response was HTTP 404") | names neither id (the defect fixed in `d4ea4061b`) | 0 |
| 4 | `273-01-w1-single-spawn-red-2` | W1 | 6 / 1 | 1 / 1 | `resolution-by-host` (host `preflight-140bfffb.localhost`) | `…00e2` / `(none: a 404) on this host; this suite seeds …00e2` / `…00e2` | 0 |
| 5 | `273-01-w2-other-project-red-2` | W2 | 6 / 1 | 1 / 0 | `database-mapping` | `00000000-0000-0000-0000-000000000001` / `00000000-0000-0000-0000-0000000000e2` / `…0001` | 0 |
| 6 | `273-01-w3-unmapped-red-2` | W3 | 6 / 1 | 1 / 0 | `database-mapping` ("the database maps no project to e2e.localhost") | `(no project)` / `00000000-0000-0000-0000-0000000000e2` / `(no project)` | 0 |
| 7 | `273-01-preflight-host` | none | 0 / 0 | 0 / 1 | `E2E SERVED PROJECT OK 00000000-0000-0000-0000-0000000000e2 (host e2e.localhost)` | `frontend_mode=host`, expected 9, unexpected 0, skipped 0; verdict 9/9, did not run 0 | 9 |
| 8 | `273-01-preflight-single` | none | 0 / 0 | 0 / 1 | `E2E SERVED PROJECT OK 00000000-0000-0000-0000-0000000000e2` (no `(host` suffix) | `frontend_mode=single`, expected 18, unexpected 0, skipped 0; verdict 18/18, did not run 0 | 18 |

- Runs 4–8 were made on the final code. Runs 1–3 were made at `3ced4260c` and are kept: run 3 is the record of the defect.
- No run was void.
- After each planted run, `git apply -R` was followed by `git diff --quiet -- apps/frontend/src tests/scripts`, and it held every time.
- psql after every host-mode run found:
  - `tenant_zone` still `NULL`;
  - 0 `project_domains` rows under `localhost`;
  - 0 `test_project_subdomain_set` / `test_project_primary_host_set` functions;
  - 0 rows for projects `…273a01`/`…273b01`;
  - 0 `e2e-273-%` users.
- "No spec body ran" comes from `results.json`: 0 tests with any result, and stats expected/unexpected/skipped all 0, with one top-level error (the global-setup abort).
- The plan's Task 3 `<automated>` verify passes on both the original and the `-2` directories.

**Project test-count deltas against the last full run (`270.1-full-4`):** 0. No canonical spec changed. `scratch-central-bank-id` lists 9 and `invitation-contract` lists 18, both unchanged.

**Projects whose path this plan changed:** every run, because global setup is on every run's path. The host-mode branch is taken by `scratch-central-bank-id` and `scratch-central-recovery`, and from 273-02 by `scratch-two-project-isolation`. Every other project takes the unchanged single branch. **273-06 re-runs `invitation-contract`, `scratch-central-bank-id` and `scratch-central-recovery` on the tip.** `scratch-central-recovery` was not run in this plan, because the plan names only the two runs above.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] An unmapped tenant host was misdiagnosed as a foreign server**
- **Found during:** Task 3, run `273-01-w3-unmapped-red`.
- **Issue:** The plan, D-01 and the operator round's D1 ★ put every host-mode check after `assertServedApp`. A correct host-mode server answers 404 on a tenant host the database does not map, and the checkout clause polls that host for 2xx. So W3 aborted as "not this checkout's dev server", with `preflight-successes` 0, and named neither project. That breaks the must-have that every failure names the observed id, the expected id and the database's answer, and H1's "no project" case could never be reached on a real server.
- **Fix:** `assertServedProjectByHost` now reads the database mapping (H1) first and then calls an injected `servedCheckout` (global setup passes `assertServedApp`). H2 and H3 come after that. H1 is a read-only database query that does not involve the server and writes nothing, so the checkout clause still runs before anything reads what the server serves, and before any row is written. Two unit cases cover the new order, and both were red first:
  - `stops at the served checkout when it fails, before any read of the served project`
  - `reads the database mapping before the served checkout, …`

  The existing ordering case was updated too. Single mode is unchanged. The README paragraph states the order.
- **Consequence for the plan's text:** W2 and W3 now end with `preflight-successes` **0**, not 1, because H1 aborts before the checkout clause prints `E2E PREFLIGHT OK`. W1 still ends with 1. This is the plan's `must_haves` truth 5 and VALIDATION's "preflight-successes 1" for W2/W3. The automated verify does not check that count, and it passes.
- **Files modified:** `tests/tests/support/servedProject.ts`, `tests/tests/utils/servedProject.test.ts`, `tests/global-setup.ts`, `tests/README.md`
- **Commit:** `d4ea4061b`

**2. [Process] One more commit than the plan's three.** The fix is its own commit between Task 2 and the Task 3 patch commit. The three W runs were repeated on the final code under `-2` directories, and the originals were kept.

**3. [Lint] Unit-test log capture.** `playwright/no-duplicate-hooks` flags vitest's top-level `beforeEach` + `afterEach` in `tests/tests/utils/`. The console spy is therefore installed once at module level and cleared in `afterEach`.

## Handed back

- **For the operator:** the order change above alters the D1 ★ wording ("after `assertServedApp`") for H1 only. If the operator wants the literal order back, the cost is that an unmapped tenant host is again reported as a foreign server, naming no project. I did not make that revert.
- **Proposed `CLAUDE.md` sentence** for § E2E preflight, after "What it asserts second". It is not applied, because CLAUDE.md is untouched:

  > **In a host-mode run** (`E2E_FRONTEND_HOST_MODE`), it also proves that the host decides the project: the database maps the run's tenant host to the suite project (read before the checkout clause, since a correct host-mode server answers 404 on an unmapped host), the server serves that project there, and a host no project holds and the central host's `/` each answer 404; any failure aborts naming the observed id, the expected id and the database's answer.

## Known Stubs

None.

## Threat Flags

None. The only new I/O is an anonymous `project_for_host` read against the local stack with the publishable key, which is in the plan's interface.

## Self-Check: PASSED

- All four commits are found in `git log`: `818f925c7`, `3ced4260c`, `d4ea4061b`, `17e926fcf`.
- All created files are present: `servedProject.test.ts` and the three plant patches. Each patch passes `git apply --check`.
- All eight run directories are present under `tests/e2e-runs/`.
