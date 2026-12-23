---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 15
subsystem: docs
tags: [docs, bank-id, oidc, host-mode, smoke, probe, load-check, e2e-harness, database-skill]
requires: [272-01, 272-02, 272-03, 272-04, 272-05, 272-06, 272-07, 272-08, 272-09, 272-10, 272-11, 272-12, 272-13, 272-14]
provides:
  - the operator's one-time central-callback registration and host-mode bank-ID notes in the deployment guide
  - the host-mode flow, the signed state and the relay's refusals on the bank-authentication page
  - Operations § Several hosts (SMOKE_HOSTS, probe --host, multi-journey load check) and the deployment-scope log lines
  - tests/README.md § The frontend in host mode and § More than one host
  - the database skill's rows for the three central-recovery functions
affects: [272-16, Phase 273, Phase 274]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/contestant-app/bank-authentication/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - tests/README.md
    - tests/IDURA-TEST-RUNBOOK.md
    - infra/README.md
    - infra/bootstrap/README.md
    - .claude/skills/database/schema-reference.md
decisions:
  - "The per-host rows.read-whole threshold (> 1000 nominations) is documented as a known limitation for small tenant projects; no code changed"
  - "The edge-functions page's stale sentence (a project-less Admin recovery 'is refused') was corrected in this plan, since docs must describe the code as it is"
metrics:
  completed: 2026-12-21
  tasks: 2
  files: 9
---

# Phase 272 Plan 15: Docs and skills for the central callback and multi-host tooling Summary

The guides, the test and infra READMEs and the database skill now describe the central bank-ID callback, the signed state, the central host's deployment-scope Admin recovery, the host-mode E2E harness, and the multi-host smoke, probe and load-check inputs, each checked against the code; the CLAUDE.md text is proposed below, not made.

## What was written, and where (headings)

| Must-have | Where |
| --- | --- |
| One-time Idura registration of `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback` (exact match) beside the single-domain URI; no provider or Supabase change per tenant; central host = first `DEPLOYMENT_HOSTS` entry and a reserved label; no new resource; the hosted third-subdomain proof; single mode unchanged | Deployment § Serving several projects (host mode) → `### Bank-ID sign-in in host mode`; a pointer from § Identity provider settings step 2 |
| The central host's project-less Admin recovery | Deployment § Serving several projects, paragraph "Admins recover a password on the central host too"; Edge Functions § The served project and § `account-access` (first paragraph) |
| `SMOKE_HOSTS` and `probe-hosted.mjs --host` beside the checks | Deployment § Checking the instance, paragraph "More than one host" |
| Host-mode flow, the three refusal classes and 503, user-visible outcomes (bare 400 on the central host; localized `invalid_state` on the tenant), the key derivation, signed in both modes, no PKCE / nonce comparison (follow-ups) | Bank authentication § The flow (steps renumbered: state check is step 3), `### The signed state`, `### Host mode`, § The error screen (`invalid_state` row), § Testing |
| `smoke_hosts` / `SMOKE_HOSTS`, probe `--host` (line formats, no-project host gets no rows line, `--check hosts.project` needs only the publishable key, the > 1000 limitation), the multi-journey load check and its `host=` lines | Operations `## Several hosts` |
| The deployment-scope recovery's log lines (`scope: "deployment"`, no `project`, `"mail":"adminRecovery"`) | Operations § Per-project figures, paragraph "Lines with no project"; Edge Functions § Logs |
| `PLAYWRIGHT_FRONTEND_HOST_MODE` (setup, restore, `frontend_mode=`, Node-side resolution, the mock's URI list, combination with the edge flag, the two scratch projects with 7 and 4 tests and their commands, phase 273's reuse, `frontend-host-mode.log` / `tenant-zone-before.txt`) | tests/README.md `### The frontend in host mode — an opt-in run` |
| `SMOKE_HOSTS` in the deployed smoke run (admission rule, three host kinds and checks, `host=<h> <check> PASS\|FAIL` lines, anonymous `project_for_host` at the tfvars ref, pipeline wiring and `served_build_after_smoke_host=`) | tests/README.md § Deployed smoke run: Inputs row, `### More than one host`, § In the pipeline |
| Runbook: central URI beside the single-mode one; the state is signed | IDURA-TEST-RUNBOOK.md Flow overview, Step 4, Troubleshooting `invalid_state`, § The mock OIDC issuer |
| `smoke_hosts` field | infra/bootstrap/README.md `## A deployment's smoke hosts`; infra/README.md § Adding a deployment item 1, resolver paragraph (twenty lines, `bad_smoke_hosts`), pipeline steps 9 and 10, the `smoke` stage row, the probe's script row |
| The three functions next to their siblings | schema-reference.md: rows after `recovery_link_request` and `access_caller_take`; `access_throttle.key` now thirteen forms (`caller:central:`, `link-central:`) |

## Tasks

| Task | Commit | Files |
| --- | --- | --- |
| 1. The docs site pages | 9fc254f59 (+ 526fadacd, the docs workspace's Prettier pass) | deployment, operations, bank-authentication, edge-functions pages |
| 2. Test and infra READMEs, skills | ef8e48e0e | tests/README.md, tests/IDURA-TEST-RUNBOOK.md, infra/README.md, infra/bootstrap/README.md, .claude/skills/database/schema-reference.md |

## Gates

- `yarn workspace @openvaa/docs build`: exit 0; the anchors linked (`#host-mode`, `#the-signed-state`, `#bank-id-sign-in-in-host-mode`, `#several-hosts`, `#serving-several-projects-host-mode`, `#capacity`) found in the built pages.
- `yarn lint:check`: exit 0 (downstream contract 247 lines match; test-keys scope 0 findings).
- `yarn format:check`: exit 0 (after the docs workspace's Prettier pass, commit 526fadacd).
- Plan greps: `central-callback` in the deployment guide, `--host` in operations, `PLAYWRIGHT_FRONTEND_HOST_MODE` in tests/README.md, `admin_recovery_link_request` in schema-reference.md, `served_build_after_smoke_host` in infra/README.md: all found. `git diff --quiet -- CLAUDE.md`: unchanged.
- No code changed, no E2E run (plan).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Stale statement in the Edge Functions page**
- **Found during:** Task 1
- **Issue:** `developers-guide/backend/edge-functions/+page.md` said a central-host Admin recovery "names no project, and is refused"; since 272-09 it is served as the deployment in host mode. § Logs listed `project` as the only scope member and § `account-access` said every body carries `project_id`.
- **Fix:** the three passages now describe the deployment-scope recovery, `access_caller_take_central` / `admin_recovery_link_request`, and the `scope` member. File not in `files_modified`.
- **Commit:** 9fc254f59

**2. Formatting:** the first commit's two pages needed the docs workspace's own Prettier (root Prettier left them differently wrapped); fixed in 526fadacd.

### Not changed

- `.claude/skills/database/SKILL.md`: already names the three functions (census, the invitation-RPC bullets) and `account-access`'s project-less Admin recovery in host mode (272-08/09 wrote them); nothing to add.
- Wording choice: the 272-14 summary says `ramping-arrival-rate`; the load-check README and code use one `constant-arrival-rate` scenario per journey and step, and the docs follow the README.

## Known limitation documented (no code change)

Each `--host`'s `rows.read-whole` line uses the root's threshold (all nominations in one read, more than 1000), so a tenant project with 1000 nominations or fewer FAILs that line. Written plainly in Operations § Several hosts and in infra/README.md's probe row.

## CLAUDE.md text for the orchestrator

Not applied. Each passage names the exact sentence it goes after.

**1. § Backend (Supabase), the Auth bullet.** After `bank authentication via OpenID Connect (Idura), IdP settings in `.env`,` insert:

> its `state` signed in both modes with a key derived from `IDENTITY_CALLBACK_SERVER_SECRET`, and in `host` mode returning through one central callback on the central host (`/api/oidc/central-callback`), which relays the signed state to the tenant host, where the code is exchanged;

**2. § Backend (Supabase), the Auth bullet.** After `… or of any global grant or an account grant on the project's account, when one is asked for,` insert:

> and in `host` mode a recovery asked on the central host's Admin App names no project and is mailed, as the deployment, to an address holding an Admin App grant anywhere, its link on the central origin,

**3. § Backend (Supabase), the Edge Functions bullet.** After `every line of a served request carries its `project`` insert:

> (the one exception: an Admin App recovery that names no project, served as the deployment in host mode, carries `scope: "deployment"` instead)

**4. § Development Commands → Testing.** After the code block that ends with the `yarn test:e2e:deployed` line, before `#### E2E Hard Rule (cardinal failure)`, add one paragraph:

> `PLAYWRIGHT_FRONTEND_HOST_MODE=1` (with `FRONTEND_PORT=5173` and a named `--project`) makes the wrapper serve the frontend in host mode on `*.localhost:5173` — the suite project on `e2e.localhost`, the central host `admin.localhost`, under a run-local `tenant_zone = 'localhost'` it restores — for the scratch projects `scratch-central-bank-id` and `scratch-central-recovery` (the latter with `PLAYWRIGHT_EDGE_HOST_MODE=1` too); `env-posture.txt` records `frontend_mode=`. See `tests/README.md` § The frontend in host mode.

**5. (Optional) § Deployment.** After `… is the entry point, and `infra/README.md` describes the roots and the pipeline.` add:

> The deployed smoke run (`SMOKE_HOSTS`, the map's `smoke_hosts`), `infra/scripts/probe-hosted.mjs --host` and the voter load check's repeated `--journey`/`--base-url`/`--confirm-target` each check several hosts of a host-mode deployment; see the Operations guide § Several hosts.

## Notes for 272-16

- No E2E closure changed in this plan (docs only); nothing to add to the nine closing runs.
- Operator touchpoints now written out in the guides: the Idura registration of the central URI (Deployment § Bank-ID sign-in in host mode), the hosted third-subdomain proof after the 264 applies (same section), a non-default central label first in `BOOTSTRAP_RESERVED_SUBDOMAINS` (same section), `smoke_hosts` per deployment (Operations § Several hosts; bootstrap README), a hosted multi-project load run (Operations § Several hosts says none has been made yet). The hosted migration push of `00046` goes through the usual deploy.
- When the close rewrites EDGE-01's narrowing and OBS-01's note, the docs already state the exception (`scope: "deployment"`, no `project`) in Edge Functions § Logs and Operations § Per-project figures.
- Possible follow-up for a later phase: relax the per-host `rows.read-whole` threshold for tenant projects, and wire `--host` / `--check hosts.project` into `deploy.yml`'s probe call (neither is done).

## Threat Flags

None. Docs name variables and placeholders only (T-272-45); the central URI is written once with "exact match" (T-272-46).

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: the nine modified files above
- FOUND: commits 9fc254f59, 526fadacd, ef8e48e0e
