---
phase: 273-two-project-isolation-proof
plan: 02
subsystem: e2e-harness
tags: [host-mode, multi-tenant, e2e, scratch-spec, RES-05]
requires: ["273-01"]
provides:
  - "opt-in project scratch-two-project-isolation (PLAYWRIGHT_FRONTEND_HOST_MODE, run with PLAYWRIGHT_EDGE_HOST_MODE too), no dependency, one worker"
  - "two-project-isolation.scratch.spec.ts: projects A (…273a01, e2e-273-a.localhost) and B (…273b01, e2e-273-b.localhost), admins alpha/beta/gamma, test (0)"
  - "support-throttle-clear.psql clears A's and B's support windows"
affects: [273-03, 273-04, 273-05, 273-06]
tech-stack:
  added: []
  patterns: ["a scratch spec that creates and removes its own projects with no setup-project dependency"]
key-files:
  created:
    - tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts
  modified:
    - tests/playwright.config.ts
    - tests/tests/specs/_scratch/README.md
    - tests/scripts/fixtures/support-throttle-clear.psql
    - tests/README.md
decisions:
  - "D-05: no dependency. The perm-1e1cg1co template's own settings row (MINIMAL_BASE_APP_SETTINGS) renders the voter home, because test (0) gets 200 and the project's data-project-id on both tenant hosts. The project lists 1 test."
  - "The election names are tagged after the Writer runs, by a service-role update of each election's name in every locale the row carries plus the pool (en, fi, sv). Template overrides were not used."
  - "project_for_host is read anonymously over PostgREST with the publishable key, as the frontend server and global setup read it. The service role holds no EXECUTE on it."
metrics:
  started: 2026-12-21T10:58:00Z
  completed: 2026-12-21T11:17:00Z
  duration: ~19 min
  tasks: 2
  commits: 2
---

# Phase 273 Plan 02: The two-project scratch project and test (0) Summary

The opt-in project `scratch-two-project-isolation` now exists. Its spec creates two projects of its own, A and B, and maps them to `e2e-273-a.localhost` and `e2e-273-b.localhost` on one host-mode frontend. The two projects differ in their data tag, published contact, `dynamic.appName` overrides, default locale and locale subset. Three admins are created: α is admin of A, β of B, and γ of both, through two project-scope grant rows. Test (0) proves the setup: both the frontend and the functions are in host mode, the central `/` answers 404, and each tenant host is mapped to its own project and serves it. Test (0) was red before the hooks existed and green after.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `7e8b05d7d` | test(273-02): the scratch-two-project-isolation opt-in project |
| 2 | `cffb3f89f` | test(273-02): two projects of the scratch spec's own on two tenant hosts |

## Task 1: the opt-in project

- **Config.** The entry was added to `SCRATCH_FRONTEND_HOST_MODE_PROJECTS` with these settings:
  - `testMatch: /two-project-isolation\.scratch\.spec\.ts$/`
  - `fullyParallel: false`, `workers: 1`
  - `Desktop Chrome` with an empty storage state
  - no `dependencies`

  The comment above the list says the spec creates its own projects and needs `PLAYWRIGHT_EDGE_HOST_MODE`. Both guard messages now name the project. The edge guard names `edge-host-mode`, `scratch-central-recovery` and `scratch-two-project-isolation`; before this it named `edge-host-mode` alone. The header bullet on the opt-in projects was extended.
- **Scratch README:** the new row, plus the run command (both flags), preceded by the throttle clear.
- **`tests/README.md` § The frontend in host mode:** "three scratch projects", a third command block that includes the throttle clear, and the collect sentence naming all three.
- **`support-throttle-clear.psql`:** clears `support:<A>:%`, `support:<B>:%`, `support-project:<A|B>` and `support-mail:<A|B>`, with one header sentence about the two projects.
- **Listings, recorded:**
  - The default `--list --grep-invert @probe` gives `Total: 1199 tests in 167 files`, with 0 `scratch-` entries.
  - With both flags and `--project scratch-two-project-isolation`, before the spec existed, it gave `Error: No tests found` / `Total: 0 tests in 0 files`.
  - With both flags and no `--project`, it gives the edge guard's refusal: "…may run only as `--project edge-host-mode`, `--project scratch-central-recovery` or `--project scratch-two-project-isolation`…".
- `yarn typecheck:tests`, `yarn lint:check`, `yarn format:check` and `yarn test:unit` (27/27 tasks) were green before the commit.

## Task 2: the projects and test (0)

**What `beforeAll` writes**, in order. Nothing requests a tenant host until both hosts are mapped at the end.
1. It removes the `e2e-273-` users and both projects, so a crashed run's leftovers are cleared.
2. For each project:
   - `ensureProject`
   - the `perm-1e1cg1co` dataset (`runPipeline`, `fanOutLocales`, `Writer`)
   - each election's name rewritten as `TWOPROJ-<P>-273 <name>` in every locale the row carries and every pool locale
   - `updateAppSettings({ admin: { email: 'contact-<p>-273@example.org' } })`
   - `customization.translationOverrides['dynamic.appName']`: `APPNAME-A-273 en|fi` for A and `APPNAME-B-273 fi|sv` for B
   - `setProjectLocales`: A `['en','fi']` with default `en`, B `['fi','sv']` with default `fi`
3. The admins:
   - α: `forceRegisterAdmin` on A's client.
   - β: `forceRegisterAdmin` on B's client.
   - γ: `forceRegisterAdmin` on A's client, then a spec-local service-role insert of `{ scope: 'project', target_type: null, target_id: B, role: 'admin' }`.
   - It asserts that γ holds exactly those two rows.
   - `grantAccount` and `grantGlobal` are not used.
4. `test_project_subdomain_set` for both labels. It asserts the returned host.

`afterAll` removes everything again. It then asserts that no `projects` row has either id and that no auth user with the prefix remains.

Each admin's password is generated per worker (`freshPassword()`), and the addresses are `e2e-273-{alpha,beta,gamma}@example.org`. Later plans sign in with them. **The opt-ins of α and β as notification recipients (D-07) are not written here.** 273-05 reads them and writes them in `beforeAll`, before any request.

### Runs

| Run dir (`tests/e2e-runs/…`) | Flags | wrapper-exit / exit | preflight fail / ok | Result |
|---|---|---|---|---|
| `273-02-two-project-red` | FE + EDGE | 1 / 1 | 0 / 1 | 1 failed: test (0), with the message `the project the database maps e2e-273-a.localhost to`, Expected `00000000-0000-0000-0000-000000273a01`, Received `null`. The central `/` 404 check and the host-mode recovery signature passed before it. Verdict: `failed 1, did not run 0` |
| `273-02-two-project` | FE + EDGE | 0 / 0 | 0 / 1 | 1 passed (10.8 s). `frontend_mode=host`, `edge_mode=host`, `observed_expected=1`, `observed_unexpected=0`, `observed_skipped=0`. `E2E SERVED PROJECT OK …00e2 (host e2e.localhost)`. Verdict: `passed 1, did not run 0` |

- Neither run was void.
- The throttle clear was applied before each run (`DELETE 0` both times).
- **psql after the green run:**
  - `tenant_zone` NULL
  - 0 `*.localhost` hosts
  - 0 helper functions
  - 0 `…273a01`/`…273b01` projects
  - 0 `e2e-273-%` users
  - 0 grants on either project
- With both flags, `--list --project scratch-two-project-isolation` gives `Total: 1 test in 1 file`. The default listing is still 1199 / 167 with no `scratch-` entry.
- The plan's Task 2 `<automated>` verify passes in full, including `git diff --quiet -- apps/frontend/src tests/scripts`.
- `grep -c "\.planning\|273-0"` on the spec is 0, and `describe.serial` appears 0 times.

**Project test-count deltas against the last full run (`270.1-full-4`):** 0. No canonical project changed. The new opt-in project lists 1 test, and its ceiling is 8 by 273-05 (no fallback taken).

**Projects whose path this plan changed:** only `scratch-two-project-isolation`, plus the guard texts. The listings of `scratch-central-bank-id` and `scratch-central-recovery` are unchanged.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `project_for_host` read anonymously, not with the service role**
- **Found during:** Task 2, while writing test (0)
- **Issue:** the plan and the behaviour say "(service-role rpc)". `306-project-domains.sql` grants EXECUTE on `public.project_for_host` to `anon` and `authenticated` only.
- **Fix:** a spec-local `projectForHost` POSTs `rest/v1/rpc/project_for_host` with the publishable key, as global setup's H1 does. The assertion and its host-naming message are as planned.
- **Commit:** `cffb3f89f`

### Process notes

- **No separate RED commit.** The red run was made on the uncommitted constants and test (0) alone, without hooks. The task's single commit holds the final file, following the plan's "one commit per task".
- **A comment-only edit after the green run.** One sentence of the spec's header was reworded: the tokens are "each read by the checks of its own kind alone". No code changed.

## Handed back

- **For 273-03:** A's and B's election names carry the data tag in `en`, `fi` and `sv`. Test (0) did not check whether the voter home's served HTML includes the election name, or which payload carries it. 273-03's first green run settles this for test (1).
- **For 273-05:** write α's and β's opt-ins in `beforeAll` (D-07, D-08).
- **CLAUDE.md** (not edited): the host-mode sentence in its § Development Commands names the two earlier scratch projects. The operator may want `scratch-two-project-isolation` added there; that is not applied:
  > … for the scratch projects `scratch-central-bank-id`, `scratch-central-recovery` (the latter with `PLAYWRIGHT_EDGE_HOST_MODE=1` too) and `scratch-two-project-isolation` (both flags, its own two projects on `e2e-273-a.localhost` and `e2e-273-b.localhost`); …

## Known Stubs

None.

## Threat Flags

None. The spec's writes and reads go to the local stack only, through the service role and the publishable key. Every row it makes is removed before and after the run.

## Self-Check: PASSED

- Commits `7e8b05d7d` and `cffb3f89f` are in `git log`.
- `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` exists.
- The run directories `273-02-two-project-red` and `273-02-two-project` exist.
