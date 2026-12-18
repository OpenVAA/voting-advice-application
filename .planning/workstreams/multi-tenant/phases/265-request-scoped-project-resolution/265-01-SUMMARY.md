---
phase: 265-request-scoped-project-resolution
plan: 01
subsystem: frontend-server-configuration
tags: [multi-tenant, project-resolution, startup-check, env]
requires: []
provides:
  - "normaliseHost (apps/frontend/src/lib/server/project/hostName.ts)"
  - "readProjectResolution, projectResolution, projectResolutionStartupProblems, ProjectResolutionConfig, ProjectResolutionUnusable (apps/frontend/src/lib/server/project/resolution.ts)"
  - "PROJECT_RESOLUTION, DEPLOYMENT_HOSTS, HOST_HEADER declared in src/env.ts"
affects: [265-02, 265-03, 265-04, 265-05, 265-06, 265-07, 265-08, 265-09]
tech-stack:
  added: []
  patterns: ["pure reader over StartupEnv plus a process-memoised accessor", "mode-aware start-up rule in STARTUP_RULES"]
key-files:
  created:
    - apps/frontend/src/lib/server/project/hostName.ts
    - apps/frontend/src/lib/server/project/hostName.test.ts
    - apps/frontend/src/lib/server/project/resolution.ts
    - apps/frontend/src/lib/server/project/resolution.test.ts
  modified:
    - apps/frontend/src/env.ts
    - apps/frontend/src/lib/server/startup/requiredEnv.ts
    - apps/frontend/src/lib/server/startup/requiredEnv.test.ts
    - apps/frontend/src/lib/server/startup/environmentReference.test.ts
    - .env.example
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
decisions:
  - "A non-string or empty PROJECT_RESOLUTION means single; the mode is compared after trim only (case-sensitive), any other value is unusable and refused at start-up"
  - "A DEPLOYMENT_HOSTS entry is malformed when it contains '/', '*', '[', ']' or whitespace, or normalises to ''; empty comma-separated entries are dropped, and a list with none left is unusable"
  - "Host-mode start-up problems are reported in the order HOST_HEADER, ORIGIN, DEPLOYMENT_HOSTS"
  - "infra/modules/frontend-service/task-environment.json left untouched: no contract test requires every env.ts name there (plan 265-03 derives the three values)"
metrics:
  duration: "~25 min"
  completed: 2026-12-15
  tasks: 3
  files: 10
---

# Phase 265 Plan 01: Project resolution configuration and start-up rules Summary

One pure module, `#lib/server/project/resolution.ts`, now decides how the deployment chooses its project (`single` on `PUBLIC_PROJECT_ID` by default, `host` with normalised `DEPLOYMENT_HOSTS`), and the production start-up check applies its mode-aware rule (ORIGIN required in `single`, refused in `host`; HOST_HEADER required in `host`) in place of the old project-id rule.

## Operator round

**operator round: all ★.** No non-★ box is ticked in `265-OPERATOR-ROUND.md`; nothing to stop on and no located change for any later task.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Read the operator round; add the host normalisation | 377beb300 |
| 2 | The resolution module and the mode-aware start-up rule (TDD) | d85b531fb |
| 3 | Templates, environment reference and the contract tests; smoke run | e2f9244a3 |

### Task 1
`normaliseHost(raw)` = `trim → toLowerCase → cut at first ':' → strip trailing dots`, mirroring `rtrim(split_part(lower(btrim(h)), ':', 1), '.')`. Six cases pass (`' A.Example.ORG.:443 '`, `x.zone..`, `''`, `[::1]:5173` → `[`, `localhost:5173`, `admin.vaalit.example`). No environment read (grep count 0).

### Task 2 (TDD)
- RED seen: `resolution.test.ts` failed (module missing) and `requiredEnv.test.ts` failed 3 cases (REQUIRED_ENV still 3 names; the host-mode environment reported `ORIGIN, PUBLIC_PROJECT_ID`; host mode with ORIGIN set reported `PUBLIC_PROJECT_ID` instead of `ORIGIN`).
- GREEN: every `<behavior>` case passes; `projectResolution()` is tested against mocked `privateEnv`/`publicEnv` (host mode, memoised identity); no `resetProjectResolutionForTests` was needed, so none is exported.
- `requiredEnv.ts`: `REQUIRED_ENV = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_PUBLISHABLE_KEY']`; `projectIdStartupProblems` deleted; `STARTUP_RULES` lists `projectResolutionStartupProblems`. `grep -c PUBLIC_PROJECT_ID requiredEnv.ts` = 0, `grep -c projectResolutionStartupProblems` = 2.
- `env.ts`: `DEPLOYMENT_HOSTS`, `HOST_HEADER`, `PROJECT_RESOLUTION` declared alphabetically (grep count 3). `PROTOCOL_HEADER` not declared (Q3 ★).
- `yarn typecheck` (frontend): 0 errors.

### Task 3
- `.env.example`: commented `PROJECT_RESOLUTION` and `DEPLOYMENT_HOSTS` in Project scoping, `HOST_HEADER` in Reverse proxy; `ORIGIN` paragraph per mode; `PUBLIC_PROJECT_ID` read in `single` mode only.
- Docs page: new "Project resolution" section (both modes, 404 for unknown/unverified/archived host, deployment hosts serve the Admin App only, `PROTOCOL_HEADER` left unset) with a table for the three variables; per-mode wording on `ORIGIN` and `PUBLIC_PROJECT_ID`; `HOST_HEADER` in the Proxy table.
- `environmentReference.test.ts`: `REQUIRED_NAMES` is the two-name `REQUIRED_ENV`, plus `SINGLE_MODE_NAMES` (`PUBLIC_PROJECT_ID`, `ORIGIN`) carried by the fixture task list.
- `task-environment.json`: **untouched**. `yarn vitest run src/lib/server/startup` passed with the new `env.ts` names absent from it; neither contract requires every `env.ts` name there. `taskEnvironment.test.ts`'s required set still equals `missingRequiredEnv({})` (the same four names, now from two rules).

## Verification

- `yarn vitest run src/lib/server/project src/lib/server/startup` (frontend): 5 files, 122 tests passed.
- `yarn test:unit`: green (frontend 13798 passed / 43 skipped; every workspace green; no `labelWrap` red).
- `yarn lint:check`: exit 0 (includes `assert:env-names-current`, `assert:env-pair-registry`). `yarn format:check`: exit 0.
- Diff scope `3e691bb67..HEAD`: only the plan's files (plus the orchestrator's own STATE.md commit).

### E2E (targeted smoke)

| Run dir | exit | passed | failed | did not run | void |
| ------- | ---- | ------ | ------ | ----------- | ---- |
| `tests/e2e-runs/265-01-voter-journey` | 0 | 5 | 0 | 0 | no `VOID-host-suspend.txt` |

Per project against `E2E-EXPECTED.json`: `voter-journey` 3 (expected 3, delta 0), `data-setup-base` 1 (1, delta 0), `data-teardown-base` 1 (1, delta 0). Title pin: each project's file+title list equals that of `tests/e2e-runs/restack-mt-full/results.json`. Preflight: 0 failures, 1 success; stack restore ok.

## Deviations from Plan

1. **[Rule 1 - test value] DEPLOYMENT_HOSTS whitespace case uses `'admin vaalit'` instead of `'a b'`.** The no-echo assertion falsely matched `'a b'` inside the message text "a bare host name". The case still exercises whitespace inside an entry. Commit d85b531fb.
2. **[Rule 2 - correctness] DEPLOYMENT_HOSTS also refuses `[`/`]` (an IPv6 literal) and an entry that normalises to `''` (e.g. `:443`).** Task 1 pins that an IPv6 literal does not survive normalisation, so such an entry could never match; two extra unit cases. Commit d85b531fb.
3. **[Rule 3 - lint] Import order of `resolution.ts`** (simple-import-sort) fixed with `eslint --fix`, folded into the Task 3 commit e2f9244a3 rather than a fourth commit.

## Known Stubs

None. `projectResolution()` has no caller yet by design; plan 265-04 wires it into the request handle.

## Threat Flags

None beyond the plan's register: T-265-01 (ORIGIN refused in host mode), T-265-03 (unknown mode unusable), T-265-04 (names only; messages unit-tested not to echo values) and T-265-05 (normaliseHost cases) are mitigated with unit cases; T-265-02 is documented on `.env.example` and the docs page.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/server/project/hostName.ts, hostName.test.ts, resolution.ts, resolution.test.ts
- FOUND commits: 377beb300, d85b531fb, e2f9244a3
