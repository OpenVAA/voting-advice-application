---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 11
subsystem: tests (deployed smoke gate)
tags: [smoke, deployed-gate, host-list, INFRA-05, project_for_host]
requires:
  - tests/tests/utils/deployedTarget.ts (runDeployedGate, fetchDocument, shaCheck, projectIdCheck, extractServedEnv)
  - public.project_for_host (anon-callable, schema/306-project-domains.sql)
provides:
  - "readSmokeHosts(env, allowed) -> Array<{ host, kind: 'tenant' | 'central' | 'public' }>"
  - "readSmokeHostAllowance(repoRoot, deployment), readCommittedTenantZone, readCentralHostLabel, DEFAULT_CENTRAL_HOST_LABEL, smokeHostsFor"
  - "runHostGates({ env, hosts, repoRoot, deployment?, fetchImpl?, timeoutMs? }) -> { checks, lines, failed }"
  - "formatHostGateLine, hostGateFailureMessage, types SmokeHost, SmokeHostKind, SmokeHostAllowance, HostGateResult, HostGateCheck"
  - "tests/deployed-global-setup.ts runs the host gates after the base gate"
affects: [272-12 (deploy.yml passes SMOKE_HOSTS), 272-15 (docs), 272-16 (close)]
tech-stack:
  added: []
  patterns:
    - "an optional input admitted only when the committed files already name its value"
    - "a page's own public key sent only to the committed Supabase ref, never to a URL the page names"
key-files:
  created: []
  modified:
    - tests/tests/utils/deployedTarget.ts
    - tests/tests/utils/deployedTarget.test.ts
    - tests/deployed-global-setup.ts
decisions:
  - "The committed tenant zone is read from the SMOKE_DEPLOYMENT entry of infra/bootstrap/deployments.auto.tfvars.json (as the plan names); an absent entry or an absent/null tenant_zone means no zone, so only the public_origin host is admitted"
  - "The central label is `central_host_label` of infra/envs/<key>/aws/terraform.tfvars when assigned, else `admin` (the frontend-service module default). The AWS roots do not declare that variable today, so every deployment reads `admin`; the reader is there so a root that starts passing it is followed"
  - "A listed public_origin host (kind `public`) is checked for origin, build and project against the tfvars' public_project_id, the base gate's own rule for that origin; project_for_host is asked only for tenant hosts"
  - "Every listed host also gets an `origin` check (both /api/health and / answered by that host); a refused connection fails it too, so every check of an unreachable host is FAIL (the base gate's origin check passes on a refused connection; the host gate is stricter)"
  - "Host refusals happen in global setup after the target line is printed and before any request, so with SMOKE_HOSTS unset the printed output and the requests are byte-for-byte today's"
  - "project_for_host is asked with POST, redirect: 'error', the header `apikey` only (no Authorization); the key is used only when it matches [A-Za-z0-9._-]+, else the check fails without a request"
  - "An empty entry in the list (`a,,b`) is refused rather than skipped"
metrics:
  duration: ~35 min
  completed: 2026-12-20
  tasks: 2
  files: 3
---

# Phase 272 Plan 11: The smoke gate over a host list Summary

`SMOKE_HOSTS` (optional comma list of bare hosts) lets the deployed smoke gate check more hosts than its base URL. The list can only name hosts the deployment's committed files already name. Each tenant host is checked for its origin, its build and a project id equal to `project_for_host(<host>)`, which the gate asks of the tfvars' Supabase ref. The central host is checked for its build and a 404 on `/`. With the list unset, the gate is exactly today's.

## Answers applied

Q10 ★ (the gate only on extra hosts; voter and contestant specs stay on `baseURL`; `assertSmokeProjects` unchanged, still exactly one project). No non-★ box is ticked, so nothing in this plan changed.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | Reading and admitting the host list | `4e8d22fd0` feat(272-11): the smoke gate admits a host list only inside the deployment's committed zone |
| 2 | The per-host gate and the global setup | `bbc05b5d1` feat(272-11): the deployed smoke gate checks every listed host |

## What was built

- **`readSmokeHosts(env, allowed)`**: unset or blank → `[]`. Each entry is trimmed, lower-cased and has one trailing dot removed. It is then classed as `public` (the `public_origin` host), `central` (`<centralLabel>.<zone>`) or `tenant` (any other single label under the zone). The function refuses the following, each by name and before any request:
  - `SMOKE INPUT INVALID`: an empty entry, a host that is not bare (scheme, port, path, user info, empty label, bad characters), or a duplicate after normalising.
  - `SMOKE TARGET REFUSED`: two labels under the zone, a host outside the zone, the zone apex, or any tenant host when no zone is committed.
- **`readSmokeHostAllowance`** reads three values: the zone from the deployment map entry, the `public_origin` host from the Supabase tfvars, and the central label from the AWS tfvars (default `admin`).
- **`smokeHostsFor`** reads no file at all when the list is unset.
- **`runHostGates`** writes one line per check, as `host=<h> <check> PASS` or `host=<h> <check> FAIL: observed …, expected …`:
  - Tenant host: `origin`, `sha`, `project`.
  - Central host: `origin`, `sha`, `voter-404`.
  - Public host: `origin`, `sha`, `project` (against `public_project_id`).
- **`hostGateFailureMessage`** begins with `DEPLOYED SMOKE GATE FAILED — N of M host checks failed`, then lists each FAIL line (each one names its host), then the runbook pointer.
- **Global setup** runs in this order:
  1. Prints the target line.
  2. Reads the deployment and admits the hosts. A refusal throws here, before any request.
  3. Runs the base gate, unchanged. If it fails, global setup throws, as today, and no host is requested.
  4. Runs the host gates and prints their lines. If any fails, global setup throws.
  5. Prints the existing OK line, unchanged.
- `git grep -n SMOKE_HOSTS -- tests` lists only `deployedTarget.ts` (the reader, its TSDoc and its messages) and `deployedTarget.test.ts`. The global setup reaches the variable only through `smokeHostsFor`.

## Red first, then green

- **Task 1 red:** `yarn test:unit:tests deployedTarget` ran 43 failed and 170 passed. All 43 new cases failed (the functions did not exist), and every existing case passed. Green: 213/213.
- **Follow-up case**, "names a missing deployment map": it failed while the map read still used the Supabase-tfvars wording (1 failed, 213 passed), and passed once the read named itself `the deployment map`.
- **Task 2 red:** 20 failed. That is all 16 `runHostGates` cases, the `hostGateFailureMessage` case and three of the five global-setup cases (`runHostGates is not a function`; the global setup printed no host lines, did not throw on a failing host, and did not refuse `t1.staging.openvaa.org`).
  - Two global-setup cases passed while red, as intended, because they pin today's behaviour: "prints today's lines and requests only the base URL when no host is listed", and "checks no host when the base gate fails".
  - Green: `deployedTarget` and `deployedSmokeGuards` together, 256/256.
- Every existing `deployedTarget` and `deployedSmokeGuards` case passes. None was edited, except that I added the `hostTrees` cleanup to the file's one top-level `afterEach`.

## Gates

| Gate | Result |
|------|--------|
| `yarn test:unit:tests deployedTarget deployedSmokeGuards` (baseline) | 190/190 |
| Same, after the plan | 256/256 |
| `yarn typecheck:tests` | exit 0 |
| `yarn eslint tests` | 0 errors; 1 warning (the existing `playwright/no-force-option` in `tests/tests/fixtures/shared/headerLogout.fixture.ts:348`) |
| `yarn format:check` | clean |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn test:unit` | exit 0; 27/27 turbo tasks; tests workspace 705 passed (639 + 66 new); frontend 16263 passed, 51 skipped |

E2E: none, as the plan says. The deployed smoke needs a deployment, and the fake-fetch unit tests prove the gate. No canonical spec, fixture or route changed, so the project test-count deltas are 0 and no title pin changed. `playwright.deployed.config.ts` is untouched and `assertSmokeProjects` still requires exactly one project.

## Deviations from Plan

**1. [Rule 1 - Accuracy] The shared file reader's error wording**
- **Found during:** Task 1.
- **Issue:** `readDeploymentTfvars` always said "the deployment's Supabase tfvars … cannot be read". Reading the deployment map through it would have named the map as a Supabase tfvars.
- **Fix:** I added an optional `what` argument whose default is the old wording, so existing messages are unchanged. The map read passes `the deployment map`. A test covers it.
- **Commit:** `4e8d22fd0`.

There were no other deviations. The extra strictness listed under decisions (the `origin` check for every host, the key's character set, refusing an empty entry, `redirect: 'error'` on the RPC) is within the plan's intent.

## Threat register

- **T-272-35:** mitigated. Only the committed `public_origin` host and one-label subdomains of the committed `tenant_zone` are admitted, and only before any request. The contestant credentials are untouched: `requireCredentialOrigin` is unchanged and the specs still run on `baseURL`.
- **T-272-36:** mitigated. `project_for_host` is asked only at `https://<tfvars project_ref>.supabase.co`. A test serves a page naming another Supabase URL and asserts that URL is never requested.
- **T-272-37:** mitigated. The input is optional, and with it unset the gate's output and requests are unchanged (pinned by a test).

## Notes for later plans

- **272-12 (deploy wiring):**
  - Pass `smoke_hosts` as `SMOKE_HOSTS`. The reader takes a comma list, trims each entry, and refuses empty entries, so `resolve-deployment.sh` should print an exact comma join with no trailing comma.
  - Empty or unset is today's gate.
  - A deployment with no `tenant_zone` in its map entry can list only its `public_origin` host.
  - The zone is read from the same map entry that holds `smoke_hosts`, so one file decides both.
  - For `deploy.yml`'s served-build re-read, `https://<host>/api/health` per host is the same request the gate makes.
- **272-15 (docs):** `tests/README.md` § Deployed smoke run should describe `SMOKE_HOSTS`. That includes the admission rule, the three host kinds and their checks, the line format, and that the RPC is asked anonymously of the tfvars' ref with the served publishable key. This plan added no docs, because its acceptance pin wants `SMOKE_HOSTS` only in the reader and its tests. Adding it to `tests/README.md` in 272-15 is expected and does not break this plan's intent.
- **272-16 (close):** nothing to run for this plan. No E2E project's closure changed, and the deployed smoke is not part of the local suite. Its canonical delta is 0.
- **Central label:** only the AWS root's tfvars is consulted. If a later change gives the AWS and Supabase roots a `central_host_label` variable, the gate follows the AWS tfvars' assignment.

## Proposed CLAUDE.md text (for the orchestrator)

None needed. The `yarn test:e2e:deployed` line already points to `tests/README.md` § Deployed smoke run, which 272-15 updates.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/utils/deployedTarget.ts, tests/tests/utils/deployedTarget.test.ts, tests/deployed-global-setup.ts
- FOUND: commits 4e8d22fd0, bbc05b5d1
