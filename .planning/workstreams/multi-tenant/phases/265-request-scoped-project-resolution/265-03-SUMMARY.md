---
phase: 265-request-scoped-project-resolution
plan: 03
subsystem: infra-frontend-service
tags: [multi-tenant, project-resolution, terraform, host-mode, docs]
requires: ["265-01"]
provides:
  - "frontend-service module: host-mode task environment derived from tenant_zone (PROJECT_RESOLUTION, DEPLOYMENT_HOSTS, HOST_HEADER); ORIGIN and PUBLIC_PROJECT_ID omitted in host mode"
  - "frontend-service variable central_host_label (default admin)"
  - "deployment guide section 'Serving several projects (host mode)'"
affects: [265-04, 265-11]
tech-stack:
  added: []
  patterns: ["derived values filtered entry by entry with for expressions over a constant map, keyed off tenant_zone"]
key-files:
  created: []
  modified:
    - infra/modules/frontend-service/main.tf
    - infra/modules/frontend-service/service.tf
    - infra/modules/frontend-service/variables.tf
    - infra/modules/frontend-service/task-environment.json
    - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
    - apps/frontend/src/lib/server/startup/taskEnvironment.test.ts
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - infra/README.md
decisions:
  - "The three host-mode entries are value entries of task-environment.json that the module drops from `active` when tenant_zone is null, so a single-domain task is unchanged (17 names) and needs no value for them"
  - "A root-given ORIGIN or PUBLIC_PROJECT_ID in host mode is dropped silently (not refused), so a root's tfvars can keep them while it flips tenant_zone"
  - "central_host_label is a module input only; no root passes it yet (default admin)"
metrics:
  duration: "~25 min"
  completed: 2026-12-15
  tasks: 2
  files: 8
---

# Phase 265 Plan 03: Host-mode task environment from tenant_zone Summary

A set `tenant_zone` now turns the frontend-service task into a host-mode task (`PROJECT_RESOLUTION=host`, `DEPLOYMENT_HOSTS=<central_host_label>.<tenant_zone>`, `HOST_HEADER=x-forwarded-host`, no `ORIGIN`, no `PUBLIC_PROJECT_ID`), a root cannot set those derived names itself, an unset `tenant_zone` leaves the task exactly as it was, and the deployment guide explains what host mode serves and why each header is or is not trusted.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Derive the host-mode task environment from tenant_zone | dbb2499f1 |
| 2 | The deployment guide's host-mode section and the infra README | 5e9d9713c |

### Task 1
- `main.tf`: `host_mode_entries` (constant map), `host_mode_values` (filtered `if var.tenant_zone != null`), `host_mode_omitted` (`ORIGIN`, `PUBLIC_PROJECT_ID` when set); `active` drops the three host-mode names without a tenant zone; `derived_values` merges the identity-provider value and the host-mode values; `kept` and `missing_values` use `omitted = concat(var.omit_environment, local.host_mode_omitted)`; `unknown_values` refuses `PUBLIC_IDENTITY_PROVIDER_TYPE` and the three host-mode names when a root gives them. `grep -c PROTOCOL_HEADER main.tf task-environment.json` = 0 / 0; `x-forwarded-host` appears in main.tf.
- `variables.tf`: `central_host_label` (default `admin`, `^[a-z0-9]([a-z0-9-]*[a-z0-9])?$`).
- `task-environment.json`: three `value`, `required: false` entries; `ORIGIN` and `PUBLIC_PROJECT_ID` descriptions add the host-mode exception.
- tftest: runs 55 → 59: `host_mode_off_without_a_tenant_zone`, `host_mode_from_the_tenant_zone`, `host_mode_value_given_by_the_root_fails`, `central_host_label_refuses_upper_case`; `environment_split`'s list-equality assertion excludes the three host-mode names.
- `taskEnvironment.test.ts`: `DERIVED_NAMES` gains the three names (problem message generalised to "is set by the module"); `REQUIRED_NAMES` unchanged (265-01 kept four names for an empty environment); new case: the list's required names less `ORIGIN`/`PUBLIC_PROJECT_ID` plus the host-mode values pass `missingRequiredEnv` with nothing missing.

### Task 2
- Deployment guide: new section "Serving several projects (host mode)" (per-host serving, 404s, central host, `/api/health` on every host, the variables table, `central_host_label`, `ORIGIN`/`PUBLIC_PROJECT_ID` omitted, trust chain through the viewer-request function and the origin secret, `PROTOCOL_HEADER` left unset unless HTTP is terminated, 10 s / 60 s windows, shared rate limit and analytics queue, unchanged single-domain deployment). The tenant-zone section's "does not yet resolve" sentence now links to it. All eight required tokens appear in backticks.
- `infra/README.md`: host-mode task environment bullet naming `central_host_label`; the "does not read the header" paragraph updated.

## Verification

- `yarn vitest run src/lib/server/startup` (frontend): 3 files, 94 tests passed.
- `yarn test:unit:infra`: 31 files, 1071 tests passed.
- `yarn lint:check`: exit 0. `yarn format:check`: exit 0.
- terraform test: CI `infra-validate` (terraform is not installed on this host; `terraform fmt -check` and `terraform test` were not run locally).
- No E2E run: no file the application serves changed. Changed files are Terraform module files, a JSON contract file, a unit test, the infra README and a docs page (list above).

## Deviations from Plan

1. **[Rule 3 - test value] tftest uses `tenant_zone = "vaa.test.example.org"` instead of `"vaalit.example"`.** The existing `tenant_zone` validation requires a name strictly under `domain` (`test.example.org`), so the plan's value would fail validation. `DEPLOYMENT_HOSTS` is asserted as `admin.vaa.test.example.org`. Commit dbb2499f1.
2. **[Rule 2 - correctness] `service.tf` precondition messages updated** (file not in the plan's list): the unknown-values message names the three host-mode names as module-set, and the missing-values message states the host-mode exception for `ORIGIN`/`PUBLIC_PROJECT_ID`. Commit dbb2499f1.
3. **[Rule 1 - test] `environment_split` assertion excludes the three host-mode names**, since they are list entries the single-domain task does not receive. Commit dbb2499f1.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-265-12 (host-mode off assertion), T-265-13 (ORIGIN omitted, asserted), T-265-14 (`host_mode_value_given_by_the_root_fails`), T-265-15 (`PROTOCOL_HEADER` absent from module, asserted absent from the host-mode task), T-265-16 (documented).

## Self-Check: PASSED

- FOUND: all eight modified files
- FOUND commits: dbb2499f1, 5e9d9713c
