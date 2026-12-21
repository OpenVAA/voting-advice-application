---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 05
subsystem: tests (E2E wrapper)
tags: [e2e-harness, host-mode, tenant-zone, project-domains, INFRA-04]
requires:
  - tests/tests/support/mockOidcIssuer.ts MOCK_OIDC_REDIRECT_URIS (272-04)
  - schema/306-project-domains.sql subdomain trigger (OV101-OV104)
provides:
  - "PLAYWRIGHT_FRONTEND_HOST_MODE=1 in tests/scripts/e2e-run.sh"
  - "public.test_project_subdomain_set(p_project_id uuid, p_label text) RETURNS text (apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql)"
  - "E2E_FRONTEND_HOST_MODE=1 in Playwright's environment under the flag"
  - "env-posture.txt frontend_mode=host|single; run-dir files tenant-zone-before.txt, frontend-host-mode.log"
affects: [272-06, 272-07, 272-10, 272-14, 272-15, 272-16, Phase 273]
tech-stack:
  added: []
  patterns: ["run-local deployment setting recorded in the run dir and restored at teardown, with a start-of-run sweep after a crash"]
key-files:
  created:
    - apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql
    - tests/tests/utils/e2eRunFrontendHostMode.test.ts
  modified:
    - tests/scripts/e2e-run.sh
decisions:
  - "Teardown deletes `kind = 'subdomain'` hosts under localhost only (the must-have's wording), so a custom `*.localhost` host of the edge host mode is never touched; a primary refused with OV104 is caught per host in a DO block and reported as a WARNING naming host and project"
  - "The start-of-run sweep runs in every run, the flagged one included, and fires on `tenant_zone = 'localhost'` OR any subdomain host under localhost, so a kept OV104 primary is retried even after the zone was put back to NULL, and a flagged run never records `localhost` as the zone to restore"
  - "database_psql now forwards its arguments to psql (`-At`, `-c`, `-v`); every existing call passes none, so their behaviour is unchanged"
  - "The suite project and the label are passed to SQL as psql variables (`:'project'`, `:'zone'`), never spliced into SQL text"
  - "ensureProject runs through `tsx --input-type=module` importing `tests/tests/utils/supabaseAdminClient.ts` (CJS mode cannot load the ESM-only @openvaa/app-shared)"
  - "The wrapper checks `project_for_host('e2e.localhost')` equals the suite project after writing it; a mismatch is FATAL exit 3"
metrics:
  duration: ~45 min
  completed: 2026-12-21
  tasks: 1
  files: 3
---

# Phase 272 Plan 05: The host-mode E2E wrapper Summary

`PLAYWRIGHT_FRONTEND_HOST_MODE=1` makes one wrapper run serve the frontend in `host` mode on `*.localhost:5173`. The central host is `admin.localhost`, and the mock issuer registers only the central callback. Before Playwright (and so the preflight) starts, the run sets a run-local `tenant_zone = 'localhost'` and maps `e2e.localhost` to the suite project as its verified primary subdomain host. Teardown deletes those hosts, puts the recorded zone back and drops the test-only definer.

## Answers applied

All ★; no non-★ box is ticked in `272-OPERATOR-ROUND.md`. Applied here: O-1 ★ (272 builds the harness), Q6 ★ (the mock's list only under this flag), Q8 ★ (run-local `tenant_zone = 'localhost'`, `test_project_subdomain_set`), Q9 ★ (`PLAYWRIGHT_FRONTEND_HOST_MODE`, port 5173, `e2e.localhost`, `admin.localhost`).

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The test-only definer, the flag, setup and teardown | `ef04a4111` test(272-05): an opt-in E2E run serves the frontend in host mode on *.localhost |

## What was built

- **Fixture** `frontend-host-mode.psql` (the `edge-host-mode.psql` form, idempotent, `BEGIN … COMMIT; NOTIFY pgrst`): `test_project_subdomain_set(uuid, text) RETURNS text` writes `<label>.<tenant_zone>` as a `subdomain` host, primary when the project has none yet, `ON CONFLICT (host) DO NOTHING`, and returns the host. `SECURITY DEFINER`, `search_path ''`, EXECUTE revoked from PUBLIC, anon and authenticated and granted to service_role. The header says it is verified only because the subdomain trigger verifies on insert.
- **Wrapper** (`tests/scripts/e2e-run.sh`):
  - Header: a usage example and a `PLAYWRIGHT_FRONTEND_HOST_MODE` paragraph (`--help` prints it).
  - Flags: `FRONTEND_HOST_MODE`, `FRONTEND_HELPER_INSTALLED`, `FRONTEND_ZONE_RECORDED`.
  - Two usage refusals (exit 2, before anything is created): a port other than 5173, and the flag together with `PLAYWRIGHT_DOWNSTREAM_FIXTURE`. It may be combined with `PLAYWRIGHT_EDGE_HOST_MODE`.
  - Start of every run (after the edge helper block): the leftover sweep (`restored a tenant_zone left by an earlier host-mode run`, logged and echoed). Then the helper is installed under the flag and dropped otherwise.
  - Step 5a (after `E2E_PROJECT_ID_RESOLVED`, before 5b and the dev server, so before the preflight):
    1. Record the zone in `tenant-zone-before.txt` (`NULL` literal).
    2. Set `tenant_zone = 'localhost'`.
    3. Run `ensureProject`.
    4. Call `test_project_subdomain_set(:'project', 'e2e')`.
    5. Check `project_for_host('e2e.localhost')` equals the suite project.

    Every step's output goes to `frontend-host-mode.log`, and a failed step is FATAL exit 3 naming the log.
  - Dev server spawn: under the flag, `export PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost`; otherwise `unset PROJECT_RESOLUTION DEPLOYMENT_HOSTS`.
  - Mock issuer start: under the flag, `MOCK_OIDC_REDIRECT_URIS=http://admin.localhost:$FRONTEND_PORT/api/oidc/central-callback`; otherwise the variable is unset.
  - Playwright start: under the flag, `E2E_FRONTEND_HOST_MODE=1`, and `NO_PROXY` and `no_proxy` each gain `,.localhost`; otherwise `E2E_FRONTEND_HOST_MODE` is unset.
  - `env-posture.txt`: `frontend_mode=host|single`.
  - Teardown (after Playwright stops and after the edge helper's drop, before the stack restore):
    1. Delete the subdomain hosts under localhost: non-primary hosts first, then each primary on its own. A primary refused with OV104 produces a WARNING naming the host and project.
    2. Restore the recorded zone (`NULLIF(:'zone','NULL')`).
    3. Drop the helper.

    A failure in any of these is a warning naming `frontend-host-mode.log`.

## Verification

- **Red first:** `tests/tests/utils/e2eRunFrontendHostMode.test.ts` (3 cases: port refusal, downstream-fixture refusal, `--help` documents the flag and `frontend_mode=host`). 3/3 red before the wrapper change, 3/3 green after.
- `bash -n tests/scripts/e2e-run.sh`: green. The plan's `<verify>` greps: all found.
- `shellcheck`: **not available** on this host (no binary, no node_modules copy). Not run.
- `git grep -n "PROJECT_RESOLUTION\|DEPLOYMENT_HOSTS" -- tests/scripts/e2e-run.sh` finds them on lines 26 and 30 (header: the existing edge paragraph and the new one) and on 1718/1720 (the dev-server spawn, set or unset). They appear nowhere else.
- **Dry setup on the local stack** (database at 00046; `tenant_zone` NULL, no `project_domains` rows before). This used the same `database_psql` form, and the wrapper's own blocks were extracted from the script with `sed` and `eval`'d:
  - Fixture install: `CREATE FUNCTION / REVOKE / GRANT / COMMIT / NOTIFY`. Privileges: anon f, authenticated f, service_role t.
  - The zone was recorded as `NULL`, then set to `localhost`. `ensureProject: done`. `test_project_subdomain_set(e2e id, 'e2e')` = `e2e.localhost`; a second call is idempotent and gives the same answer.
  - `project_for_host('e2e.localhost')` = `00000000-0000-0000-0000-0000000000e2` (the suite project). The row is `e2e.localhost|subdomain|primary|verified`.
  - `test_project_subdomain_set(…, 'admin')` was refused: `ERROR: project_domains: the label "admin" is reserved` (OV102, psql exit 3). `project_for_host('admin.localhost')` = NULL.
  - Teardown SQL: `DELETE 0`, `DO` (the primary deleted). `tenant_zone` is back to `NULL` and 0 `*.localhost` rows remain.
  - Two-host case: `e2e.localhost` (primary) plus `second.localhost` (non-primary), both under the suite project. Teardown left 0 rows and raised no OV104.
  - OV104 case: `e2e.localhost` plus a custom sibling `custom-sibling.example`. The teardown kept `e2e.localhost` with `WARNING: frontend host mode: the primary host e2e.localhost of project 00000000-…-0000000000e2 was kept: the project has a host of another kind (OV104)`, repeated on stderr as `e2e-run.sh: WARNING …` with the log path. The delete exited 0, so the teardown went on.
  - The wrapper's own 5a block and teardown block, eval'd from the script, gave the same answers. Their flags end as `zone_recorded=false helper_installed=false`, and the helper count is 0.
  - A non-NULL recorded zone (`example.org`) round-trips: it is `localhost` during the run and `example.org` after the teardown. It was then set back to NULL.
  - Crash case: the flagged setup was left mapped, then a default run's start block ran. It logged `restored a tenant_zone left by an earlier host-mode run`, the zone is NULL, 0 rows remain and the helper is dropped.
  - End state of the stack: `tenant_zone` NULL, 0 `project_domains` rows, no helper.
- **Gates:**
  - `yarn test:unit` (DENO_CERT set): exit 0, 27/27 tasks, tests workspace 708 + 1093.
  - `yarn lint:check`: exit 0.
  - `yarn format:check`: exit 0.
  - `yarn typecheck:tests`: exit 0.
- **E2E (default mode, since the default path changed):** `tests/e2e-runs/272-05-bank-auth`, `--no-db-reset --no-watch --project bank-auth`. Wrapper exit 0, preflight 1 success and 0 failures, 16 expected, 0 unexpected, 0 flaky, 0 skipped, no VOID marker, restore ok. `env-posture.txt` has `frontend_mode=single`, and `frontend-host-mode.log` shows `drop at start` (the `NOTICE … does not exist, skipping`). Project test-count deltas: 0 (no spec changed). Title pins unchanged.
- No run with the flag (as planned; 272-06 makes the first one). Without 272-06's config, a flagged run's preflight would ask `baseURL` (not a tenant host) and fail.

## Deviations from Plan

**1. [Rule 1 - Bug] `keyArgvHygiene` turned red on the first form of the `ensureProject` call**
- **Found during:** Task 1, the full `yarn test:unit`.
- **Issue:** `SUPABASE_URL="$SUPABASE_URL" SUPABASE_SECRET_KEY="$SECRET_KEY" …` on one logical line makes the source guard classify `SUPABASE_URL` as a key variable, so the three existing `curl "$SUPABASE_URL/…"` lines were flagged.
- **Fix:** in the subshell, `export SUPABASE_URL` and `export SUPABASE_SECRET_KEY="$SECRET_KEY"` on lines of their own. The key never reaches an argv (it was in the environment in both forms). The guard is green, and the dry setup was re-run green.
- **Commit:** `ef04a4111` (fixed before the commit).

**2. [Rule 2] The start-of-run sweep is broader than the plan's wording**
- The plan says "every run without the flag … when it finds `tenant_zone = 'localhost'`". The sweep runs in **every** run, and it also fires on any leftover subdomain host under localhost. Without this, a flagged run after a crash would record `localhost` as the zone to restore. And the plan's own promise that a kept OV104 primary is "retried by the next run's start-of-run restore" would never be kept, because the teardown has already put the zone back to NULL by then.

**3. [Rule 2] Default runs unset `MOCK_OIDC_REDIRECT_URIS` (mock issuer) and `E2E_FRONTEND_HOST_MODE` (Playwright)**
- This mirrors the plan's `unset PROJECT_RESOLUTION DEPLOYMENT_HOSTS`, so a value in an operator's shell cannot turn a default run strict or host-mode. It is not visible in any default run here (the `bank-auth` run above is green).

**4. Added test file** `tests/tests/utils/e2eRunFrontendHostMode.test.ts` (not in `files_modified`). It is the red-first proof of the two usage refusals and the `--help` text, in the form of `e2eRunEdgeHostMode.test.ts`.

## Decisions for operator review

- Teardown deletes only `kind = 'subdomain'` hosts under localhost (custom `*.localhost` hosts are left to their owners, e.g. `edge-host-mode`'s spec). If every `*.localhost` row should go, drop `kind = 'subdomain' AND` from `frontend_hosts_delete_sql` and from the sweep's EXISTS.
- Deviation 2's broader sweep.

## For the next plans

- **272-06 (Playwright side):**
  - Read `E2E_FRONTEND_HOST_MODE=1` (set by the wrapper only under the flag). `runOriginFromEnv()` should answer `http://e2e.localhost:${FRONTEND_PORT}`, and `E2E_CENTRAL_ORIGIN` should be `http://admin.localhost:${FRONTEND_PORT}`.
  - The wrapper has already added `.localhost` to `NO_PROXY`/`no_proxy` for the Playwright process. Node still needs `localhostResolution.ts` (no `*.localhost` resolution on this host).
  - The suite project already exists and `e2e.localhost` is its verified primary host before global setup. `ensureProject()` in global setup is then a no-op upsert.
  - The flagged run's command: `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`. Port 5173 must be free; the default wrapper port here is 5273.
  - If the first flagged run fails before Playwright, read `frontend-host-mode.log` and `tenant-zone-before.txt` in the run dir.
  - The dev server keeps `PUBLIC_PROJECT_ID` exported in host mode too (harmless: host resolution does not read it). It carries `IDENTITY_CALLBACK_SERVER_SECRET` from `frontend.env`, which is the same value as `playwright.env`'s.
- **272-07:**
  - The mock issuer is strict in the flagged run: only `http://admin.localhost:5173/api/oidc/central-callback` is accepted.
  - A third project's subdomain can be written by `create_project` (the zone is `localhost` for the run) or by `test_project_subdomain_set(<id>, '<label>')`, executable by the service role. Each such host is deleted by the teardown when it is a subdomain host.
  - Keep the extra projects free of custom hosts, or delete them in `afterAll`, or their primaries meet OV104 and are only warned about.
- **272-10 (central recovery scratch):** both flags combine (`PLAYWRIGHT_EDGE_HOST_MODE=1 PLAYWRIGHT_FRONTEND_HOST_MODE=1`). The edge helper and this helper are installed side by side, and each is dropped in its own teardown step (the edge drop first).
- **272-14 (load check dry run):** a host-mode dev server is this wrapper's flag. For a standalone server, reproduce:
  - `PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost` on the dev server;
  - `tenant_zone = 'localhost'`;
  - `test_project_subdomain_set` from the fixture (install it with psql; drop it afterwards).

  Remember to restore the zone. A later wrapper run's start sweep does it if forgotten, and logs it.
- **272-15 (docs):** `tests/README.md` has a section on `PLAYWRIGHT_EDGE_HOST_MODE` (line ~84) but none yet on this flag. This plan did not touch it (not in `files_modified`). Proposed CLAUDE.md text for § Testing, for the orchestrator: "`PLAYWRIGHT_FRONTEND_HOST_MODE=1` (with `FRONTEND_PORT=5173` and `--project`) serves the frontend in host mode on `*.localhost:5173` — central host `admin.localhost`, the suite project on `e2e.localhost` under a run-local `tenant_zone = 'localhost'` that the wrapper restores; `env-posture.txt` records `frontend_mode=`."
- **272-16 (close):** the `bank-auth` run above already exercises the changed default path. Every closing run's `env-posture.txt` should read `frontend_mode=single` except the scratch runs. After the close, the stack should show `tenant_zone` NULL and no `*.localhost` subdomain rows.

## Threat model

- T-272-15 (leftover zone or rows): mitigated by the teardown restore and the start-of-run sweep in every run, both shown on the stack above.
- T-272-16 (definer reaching a deployment): `.psql` outside `schema/` and migrations, installed only under the flag, dropped by every other run, service role only (privileges checked).
- T-272-17 (flag in a canonical run): refused with the downstream fixture here. The refusal without `--project` is 272-06's config guard.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql, tests/tests/utils/e2eRunFrontendHostMode.test.ts, tests/scripts/e2e-run.sh
- FOUND: commit ef04a4111
- FOUND: tests/e2e-runs/272-05-bank-auth (exit 0, 16/16)
