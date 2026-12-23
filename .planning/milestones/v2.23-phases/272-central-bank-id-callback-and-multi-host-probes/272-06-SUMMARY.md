---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 06
subsystem: tests (Playwright config, E2E harness)
tags: [e2e-harness, host-mode, localhost-resolution, scratch-spec, INFRA-04]
requires:
  - tests/scripts/e2e-run.sh PLAYWRIGHT_FRONTEND_HOST_MODE (272-05)
  - the signed state and the host-only flow cookie (272-03)
provides:
  - "PLAYWRIGHT_FRONTEND_HOST_MODE guard in tests/playwright.config.ts (refused without named projects or with a wildcard)"
  - "scratch-central-bank-id and scratch-central-recovery projects, collected only under the flag, each on data-setup-base alone"
  - "runOriginFromEnv() -> http://e2e.localhost:<port> and centralOriginFromEnv() -> http://admin.localhost:<port> under E2E_FRONTEND_HOST_MODE"
  - "tests/tests/support/localhostResolution.ts: installLocalhostResolution(), isLabelledLocalhost(), localhostDispatcher()"
  - "tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts test (0) `central bank-id: host mode is served`"
affects: [272-07, 272-10, 272-14, 272-15, 272-16, Phase 273, Phase 274]
tech-stack:
  added: []
  patterns: ["a global fetch dispatcher that rewrites <label>.localhost to localhost with the original Host header and delegates every request to the dispatcher it replaced"]
key-files:
  created:
    - tests/tests/support/localhostResolution.ts
    - tests/tests/utils/localhostResolution.test.ts
    - tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts
  modified:
    - tests/playwright.config.ts
    - tests/tests/utils/runOrigin.ts
    - tests/tests/utils/mailedLink.ts
    - tests/tests/utils/mailedLink.test.ts
    - tests/tests/specs/_scratch/README.md
decisions:
  - "Node-side resolution is a delegating dispatcher that sends <label>.localhost:<port> to localhost:<port> with Host: <label>.localhost:<port>, not an Agent with connect.lookup: the hoisted undici 8.14.0 Agent is refused by Node 24.21's bundled undici 7.29.1 fetch (`invalid onRequestStart method`, measured), and Node exposes no Agent of its own"
  - "The origin helpers live in tests/tests/utils/runOrigin.ts, which mailedLink.ts already re-exports and which the config and global setup import; mailedLink.ts re-exports centralOriginFromEnv beside runOriginFromEnv"
  - "The host-mode flag is read as non-empty (`!!process.env.E2E_FRONTEND_HOST_MODE`), the convention of the config's other opt-in flags"
  - "No E2E_CENTRAL_ORIGIN variable: the central origin is derived by centralOriginFromEnv() from the same flag and port, so nothing can disagree with the run origin"
metrics:
  duration: ~40 min
  completed: 2026-12-21
  tasks: 2
  files: 8
---

# Phase 272 Plan 06: The host-mode run's Playwright side Summary

Under `PLAYWRIGHT_FRONTEND_HOST_MODE` the Playwright config refuses a run that names no projects. It collects two scratch projects, each on `data-setup-base` alone, and installs a fetch dispatcher in the runner and in every worker so that Node reaches `<label>.localhost`. Under the wrapper's `E2E_FRONTEND_HOST_MODE`, every project's `baseURL` (and so the preflight) is `http://e2e.localhost:5173`, and `centralOriginFromEnv()` answers `http://admin.localhost:5173`. The first scratch test fails by name unless the frontend really runs in host mode. It was seen red with the dev server planted in single mode and green in host mode.

## Answers applied

All ★. No non-★ box is ticked in `272-OPERATOR-ROUND.md`. Applied here: O-1 ★ (272 builds the harness) and Q9 ★ (`PLAYWRIGHT_FRONTEND_HOST_MODE`, port 5173, `e2e.localhost`, `admin.localhost`), as decision D-13.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The config guard, the scratch projects, the origins and Node-side resolution | `5ea9c4594` test(272-06): the host-mode run's Playwright side |
| 2 | The harness's first scoped proof, red then green | `488d841bd` test(272-06): a scratch test proves the host-mode run |

## What was built

- **`tests/playwright.config.ts`**
  - The FRONTEND-HOST-MODE GUARD, in the edge guard's form (runner only, `projectArguments`, wildcard refused). Seen refusing `PLAYWRIGHT_FRONTEND_HOST_MODE=1 npx playwright test --list` by name: `Error: PLAYWRIGHT_FRONTEND_HOST_MODE is set, but the command line does not name its projects (--project: []) …`.
  - `installLocalhostResolution()` at module load when `PLAYWRIGHT_FRONTEND_HOST_MODE || E2E_FRONTEND_HOST_MODE` is set.
  - `SCRATCH_FRONTEND_HOST_MODE_PROJECTS`:
    - `scratch-central-bank-id`: Desktop Chrome, empty `storageState`, `ignoreHTTPSErrors`, `workers: 1`, `fullyParallel: false`, `dependencies: ['data-setup-base']`.
    - `scratch-central-recovery`: the same without `ignoreHTTPSErrors`; its spec is 272-10's.

    Both are spread last, only under the flag, with a scratch comment (`see phase 274`). The header's opt-in list has one more bullet, carrying the run command.
- **`tests/tests/utils/runOrigin.ts`**: `runOriginFromEnv()` names `e2e.localhost` under `E2E_FRONTEND_HOST_MODE`, otherwise `localhost`, with the same port rule (`FRONTEND_PORT`, else `5173 + 10 × slot`). The new `centralOriginFromEnv()` answers `http://admin.localhost:<port>` under the flag, and otherwise `runOriginFromEnv()`. `mailedLink.ts` re-exports both, and the sentence in its header that named `http://localhost:<FRONTEND_PORT>` now names the origin `runOriginFromEnv` gives.
- **`tests/tests/support/localhostResolution.ts`**:
  - `isLabelledLocalhost(hostname)` takes one or more labels under `localhost`, with or without the trailing dot, in any case. It does not take `localhost` itself or any other host.
  - `localhostDispatcher(replaced)` sends a request for `<label>.localhost:<port>` to `localhost:<port>` with `Host: <label>.localhost:<port>`. It handles both the object and the flat-list header forms, and hands every other request to `replaced` unchanged.
  - `installLocalhostResolution()` is idempotent (a marker symbol on the installed dispatcher). It loads Node's bundled undici by constructing a `Headers` when the slot is still empty, then replaces `globalThis[Symbol.for('undici.globalDispatcher.1')]`. Under `NODE_USE_ENV_PROXY=1` the replaced dispatcher is the `EnvHttpProxyAgent`, so every other request keeps the proxy, and a rewritten one goes to `localhost`, which `NO_PROXY` holds (as it must already, for the stack's `127.0.0.1`). The TSDoc explains why it exists and says that only the host-mode run installs it.
- **`tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts`**:
  - Scratch header (`see phase 274`, the only phase reference).
  - `beforeAll`: `setupFromTemplate('perm-identity-provider', { appSettingsOverride: … ['identity_provider', 'email', 'code'] })`, then `removeIdentityProviderUsersAndEntities`.
  - `afterAll`: `runTeardownAsserted('e2e-bankauth-idp-', client)` and the user removal.
  - The file has no `describe.serial`.
  - Test (0), `central bank-id: host mode is served`. Each assertion carries a message naming what the harness failed to provide:
    1. The runner names the tenant and central hosts.
    2. `e2e.localhost/` answers 200 with `data-project-id` = the suite project.
    3. `admin.localhost/` answers 404.
    4. `admin.localhost/admin/login` answers 200.
    5. Bare `localhost/` answers 404.
    6. A POST from the tenant page to `/api/oidc/authorize` with `{ intent: 'sign_in' }` answers 200, and the browser then holds `oidc_state` for `e2e.localhost` with `secure: true` and `domain: 'e2e.localhost'` (host-only).
- **Scratch README**: two rows and both run commands (the recovery one also with `PLAYWRIGHT_EDGE_HOST_MODE=1`).

## Verification

### Unit (red first)

- **mailedLink:** 5 new cases red before the change (two `runOriginFromEnv` host-mode cases; `centralOriginFromEnv is not a function` ×3). The empty-flag case was already green, which is the existing behaviour. The existing cases are unchanged.
- **localhostResolution:** the file was red on its missing module, then all 7 cases green:
  - the hosts taken and the hosts left alone;
  - the object-header and list-header rewrites;
  - the non-`.localhost` requests (`https://example.org`, `http://127.0.0.1:54321`, `http://localhost:5173`) handed unchanged to a recording fake;
  - `NODE_USE_ENV_PROXY === '1'` asserted;
  - a real `fetch` to a throwaway `127.0.0.1` server through `http://e2e.localhost:<port>/` answers `host=e2e.localhost:<port>`.
- **Planted control:** with both `installLocalhostResolution()` calls removed, the fetch case went red with `getaddrinfo ENOTFOUND e2e.localhost`. The file was restored from a scratch copy.
- **Results:** `yarn test:unit:tests localhostResolution mailedLink`: 59/59. Full `yarn test:unit` (DENO_CERT set): exit 0, 27/27 turbo tasks, then the tests workspace 721 and the infra workspace 1124.

### Static gates

- `yarn typecheck:tests` exit 0.
- `yarn eslint tests` exit 0: 0 errors and 1 warning. The warning is pre-existing, in `tests/tests/fixtures/shared/headerLogout.fixture.ts:348` (`no-force-option`), a file this plan did not touch.
- `yarn format:check` exit 0.

### Listings

- **Default** `cd tests && npx playwright test --list --grep-invert @probe`: `Total: 1199 tests in 167 files`. All 148 projects equal `E2E-EXPECTED.json` (its only other key, `total`, is 1199). 0 `scratch-` projects. Re-checked after the spec file existed: still 1199, 0 scratch.
- **`PLAYWRIGHT_FRONTEND_HOST_MODE=1 … --list --project scratch-central-bank-id`**: before Task 2, 2 tests (`data-setup-base`, `data-teardown-base`). After Task 2, **3** (those two plus the project's own test), under the ceiling of 10. `grep -c "perm\|identity-provider\]"` = 0.
- **`PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 … --list --project scratch-central-recovery`**: **2** (`data-setup-base`, `data-teardown-base`; the spec is 272-10's), under the ceiling of 8.

### E2E (the plan's only two runs)

| Run dir | Control | Wrapper exit | Result | Preflight | Void | Posture |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/272-06-host-mode-red` | `e2e-run.sh:1720` planted to `export PROJECT_RESOLUTION=single DEPLOYMENT_HOSTS=admin.localhost` | 1 | 2 passed (setup, teardown), **1 failed**: `central bank-id: host mode is served` at `the central host admin.localhost serves a voter page: the frontend runs in single mode, not host mode` (`toBe(404)`) | 0 failures / 1 success | no marker | `frontend_mode=host`, `edge_mode=single` |
| `tests/e2e-runs/272-06-host-mode` | none (plant reverted with `git checkout -- tests/scripts/e2e-run.sh`; `git diff --quiet` held) | **0** | **3 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run | 0 failures / 1 success | no marker | `frontend_mode=host`, `edge_mode=single`, `observed_expected=3` |

- **The plan's `<verify>`** (exit 0, no VOID, `frontend_mode=host`, `e2e-run.sh` clean): holds.
- **The restore after each run:** `frontend-host-mode.log` shows `tenant_zone before: NULL` … `DELETE 0` / `DO` / `UPDATE 1` / `DROP FUNCTION`. psql after the green run (and after the red one): `tenant_zone` NULL, 0 `*.localhost` rows in `project_domains`, 0 `test_project_subdomain_set` functions. The stack restore was `ok` in both runs.
- **N:** 3 (the spec's 1 test plus 2 setup/teardown), at most 10.

### Assumptions as found

- **A1 (Secure cookie on `http://e2e.localhost`):** **true.** Chromium kept `oidc_state` with `secure: true` and a host-only `domain: 'e2e.localhost'` on the plain-http tenant host. No product change is needed.
- **A2 (Node-side `*.localhost` resolution):** **false without help, as found at planning; fixed.** Node 24 answers `ENOTFOUND` (the unit plant shows it). `localhostResolution.ts` makes Node's fetch reach the tenant host, proven in the unit suite with `NODE_USE_ENV_PROXY=1`, and in the runner by the green preflight. In host mode bare `localhost` answers 404 (test (0)), so a preflight that passes must have read the suite project from `e2e.localhost` through Node.
- **A4 (the existing preflight on the mapped tenant host):** **true.** `baseURL` is `runOriginFromEnv()` = `http://e2e.localhost:5173` under `E2E_FRONTEND_HOST_MODE` (the test's first assertion reads the same expression in the worker). `assertServedApp` (`/@fs`) and `assertServedProject` passed there in both runs (1 success, 0 failures), with the host mapped by 272-05's step 5a before Playwright started.

## Deviations from Plan

**1. [Rule 3 - Blocking] Node-side resolution delegates instead of using an `Agent` with `connect.lookup`**
- **Found during:** Task 1.
- **Issue:** the plan's preferred form is an `Agent` with its own lookup in the global dispatcher slot. Its only source would be the hoisted `undici` 8.14.0, and Node 24.21's fetch (bundled undici 7.29.1) refuses that Agent: `InvalidArgumentError: invalid onRequestStart method` (measured in a scratch script). Node exposes no Agent of its own.
- **Fix:** a dispatcher that rewrites the origin of `<label>.localhost` requests to `localhost` (same scheme and port), sets the `Host` header to the original host, and delegates every request to the dispatcher it replaced. The outcome is the plan's: `*.localhost` resolves as `localhost`, and every other request goes through the replaced env-proxy agent unchanged. "Direct" for the rewritten request rests on `NO_PROXY` holding `localhost`, which it does here, and which the stack's own `127.0.0.1` traffic already requires. The unit behaviour is restated for this shape: the "lookup maps" cases test `isLabelledLocalhost` and the origin/Host rewrite, and the recording-fake case asserts that non-`.localhost` requests reach the replaced dispatcher unchanged. Scope: only plain `http`. A TLS request to `*.localhost` would carry `localhost` as its server name; nothing in the run makes one.
- **Commit:** `5ea9c4594`.

**2. [Rule 3] `tests/tests/utils/runOrigin.ts` modified (not in `files_modified`)**
- `runOriginFromEnv` lives there; `mailedLink.ts` only re-exports it, and the config and global setup import it from there. Both helpers are implemented in `runOrigin.ts`, and `mailedLink.ts` re-exports `centralOriginFromEnv` too, so the plan's key link (`mailedLink.ts` → `E2E_FRONTEND_HOST_MODE`) holds through the re-export.

**3. Lint form in `localhostResolution.test.ts`:** the throwaway server is created inside its `it` with `try/finally`, not in `beforeAll`/`afterAll`, because `playwright/no-duplicate-hooks` flags vitest's hook pair in this directory.

## Decisions for operator review

- Deviation 1 (delegating dispatcher instead of an Agent). If a direct connection that does not depend on `NO_PROXY` is wanted, the remaining route is to add `undici@7` matching Node's bundled copy as a dependency, which the plan rules out for `tests/`.
- There is no `E2E_CENTRAL_ORIGIN` variable (D-13 names one). `centralOriginFromEnv()` derives the central origin from the same flag and port.

## Canonical projects whose run is deferred to 272-16

`runOrigin.ts` (and so `mailedLink.ts`) changed. The default path's answers are unchanged without the flag (the existing unit cases are green, and the default listing is unchanged), but the consumers' browser runs are 272-16's:
- `invitation-contract`, `invitation-landing`, `admin-account-flows`, `contestant-password-recovery`;
- `admin-contestants` (imports `runOriginFromEnv` from `mailedLink`);
- the consumers inside `contestant-identity-provider-matrix`'s closure (`identityProviderFlow.fixture.ts`, `invitationFlow.fixture.ts`), i.e. `contestant-identity-provider` and `contestant-identity-provider-matrix`.

`playwright.config.ts` and `global-setup.ts` read `runOriginFromEnv()` for every project's `baseURL`, so every closing run checks it.

Project test-count deltas against the last full run: **0** in the default suite (1199, every project equal to `E2E-EXPECTED.json`). Title pins are unchanged. The scratch projects are outside the count.

## For the next plans

- **272-07 (bank-ID round trips):**
  - Add tests to `central-bank-id.scratch.spec.ts` after test (0). Keep them independent (no `describe.serial`), and re-record the `--list` total against the ceiling of 10 (now 3).
  - The spec's `beforeAll` already seeds `perm-identity-provider` with `identity_provider` in the candidates' registration modes.
  - Drive the flow through the browser. Node's fetch reaches `*.localhost` in the runner and in the workers, but Playwright's `request` fixture uses Playwright's own HTTP client, not Node's fetch, so it is not covered by `localhostResolution.ts`. Use `page.evaluate(fetch)` from a tenant page, as test (0) does.
  - The flow cookie is kept host-only on `e2e.localhost` (A1 settled).
  - `centralOriginFromEnv()` gives `http://admin.localhost:5173`.
- **272-10 (central recovery):**
  - The project `scratch-central-recovery` already exists; write `tests/tests/specs/_scratch/central-recovery.scratch.spec.ts` (the `testMatch` is `/central-recovery\.scratch\.spec\.ts$/`).
  - Run it with both flags. Its closure is now 2 (ceiling 8).
  - The guard's message names both scratch projects.
- **272-14 (load-check dry run):** a standalone Node script that calls `*.localhost` can `import { installLocalhostResolution } from 'tests/tests/support/localhostResolution'`, or use curl's `--resolve` (`curl` does not resolve `*.localhost` either under plain glibc unless it special-cases it).
- **272-15 (docs):** `tests/README.md` needs the host-mode section (the guard, the two scratch projects, `runOriginFromEnv`/`centralOriginFromEnv`, `localhostResolution.ts`). Proposed CLAUDE.md addition for § Testing, for the orchestrator: "Under `PLAYWRIGHT_FRONTEND_HOST_MODE=1` the Playwright config refuses a run without `--project` and collects only the scratch projects `scratch-central-bank-id` and `scratch-central-recovery`; every project's `baseURL` is the tenant host `http://e2e.localhost:5173`, the central host is `http://admin.localhost:5173`, and Node's fetch reaches `*.localhost` through `tests/tests/support/localhostResolution.ts`."
- **272-16 (close):**
  - Run the canonical projects listed above.
  - The full run's `env-posture.txt` must read `frontend_mode=single`, and after it `tenant_zone` must be NULL with no `*.localhost` rows.
  - The default `--list --grep-invert @probe` must still be 1199 with no `scratch-` project.
- **Phase 273:** the harness is reusable as is. The preflight already runs against `e2e.localhost` in host mode; 273 owns its host-mode assertions.

## Threat model

- **T-272-18 (a single-mode server counted as host mode):** mitigated. Test (0) asserts the central host's voter 404 and bare `localhost`'s 404, and the planted single-mode spawn was seen red by name.
- **T-272-19 (scratch projects leaking into the canonical suite):** mitigated. They are collected only under the flag, which is refused without `--project`. The default list stays 1199 with 0 scratch projects.
- **T-272-20 (the resolution override in default runs):** mitigated. It is installed only under `PLAYWRIGHT_FRONTEND_HOST_MODE` or `E2E_FRONTEND_HOST_MODE`, and the wrapper unsets the latter in every other run.

## Known Stubs

None. `scratch-central-recovery` collects no test until 272-10 writes its spec, as planned.

## Self-Check: PASSED

- FOUND: tests/tests/support/localhostResolution.ts, tests/tests/utils/localhostResolution.test.ts, tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts, tests/tests/utils/runOrigin.ts
- FOUND: commits 5ea9c4594, 488d841bd
- FOUND: tests/e2e-runs/272-06-host-mode-red (exit 1, 1 failed by name), tests/e2e-runs/272-06-host-mode (exit 0, 3/3)
