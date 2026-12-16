---
phase: 265-request-scoped-project-resolution
plan: 11
subsystem: e2e-record
tags: [multi-tenant, e2e, phase-close]
requires: ["265-01 to 265-10"]
provides: ["Phase 265 closing record: single-mode full run green against restack-mt-full"]
affects: [268, 270, 271, 273]
metrics:
  completed: 2026-12-16
  tasks: 2
---

# Phase 265 Plan 11: Phase-closing E2E record Summary

Phase 265 closes on a complete green full run in `single` mode: 1125/1125 against `restack-mt-full`'s 1125, every project's count equal to `restack/E2E-EXPECTED.json` (delta 0), then the consent-free project 7/7.

## Tip and baseline

- Code tip: `8deda8997` (last code commit of 265-10). The recorded tip `82fe423aa` adds only `.planning/` files on top of it (`git diff --stat 8deda8997..82fe423aa -- . ':!.planning'` is empty).
- Baseline: `tests/e2e-runs/restack-mt-full`, 1125 at `cceab5870`; no other phase merged since, so the expected total is 1125 + 0.
- Single mode: `grep -E "^(PROJECT_RESOLUTION|DEPLOYMENT_HOSTS|HOST_HEADER)=" .env` printed nothing; the preflight passed in both runs.

## Runs

| Run dir | head | exit | void | passed | failed | did not run | delta |
| ------- | ---- | ---- | ---- | ------ | ------ | ----------- | ----- |
| `265-10-perm-closed-project` (serves as `265-full`) | `8deda8997` | 0 | no | 1125 | 0 | 0 | 0 |
| `265-full-consent-free` | `82fe423aa` | 0 | no | 7 (5 in `analytics-consent-free` + setup + teardown) | 0 | 0 | 0 |

The plan names `265-full` for run 1. The 265-10 targeted run, started with `--project perm-closed-project`, ran the full suite through the project's dependencies on the same code tip, on a quiet host, so it is a complete full run; a second full run of an unchanged tree was not made. Title pins: the base directory `restack-mt-full` is not in this container (fresh clone), so titles are pinned by per-project count only.

## Task 1 record

- Phase schema and fixture diff (`git log 14804ec4d..HEAD --grep='(265-'` over `apps/supabase/supabase`, `tests/tests`, `tests/playwright.config.ts`, `packages/dev-seed/src/templates`): empty. The whole-tip diff of those paths since `14804ec4d` is also empty, so no sibling phase is attributed.
- `yarn assert:migrations-frozen`: green, 41 migrations.
- `yarn assert:project-id-reads`: corpus 1106 files (floor 880), 0 violations, self-test 4 planted lines flagged.
- `yarn test:unit`, `yarn lint:check`, `yarn format:check`, `yarn typecheck`: green on `8deda8997` (see 265-10-SUMMARY for the cloud-env notes).
- terraform test of 265-03: pending CI (no `infra-validate` run on this branch; PR #960 targets `feat/admin-content-editing`).

### Targeted runs per plan (from each SUMMARY)

| Plan | Runs | Result |
| ---- | ---- | ------ |
| 01 | `265-01-voter-journey` | green, delta 0 |
| 02 | `265-02-voter-journey` | green, delta 0 |
| 03 | none (infra and docs only) | — |
| 04 | `265-04-perm-closed-project` | green, all 140 projects, 1125, delta 0 |
| 05 | `265-05-perm-closed-project` | green, delta 0 |
| 06 | `265-06-perm-closed-project`, `265-06-analytics-consent-free` | green, delta 0 |
| 07 | `265-07-perm-closed-project`, `265-07-analytics-consent-free` | green, delta 0 |
| 08 | none (lint guard only) | — |
| 09 | `265-09-perm-closed-project` | green, delta 0 |
| 10 | `265-10-perm-closed-project` | green, 1125, delta 0 |

The run directories of plans 01 to 09 were made in an earlier container and are not present here; their results are as recorded in those SUMMARYs. Seen-red controls are listed in each plan's SUMMARY (05: refusal writer; 06: ignore-the-event; 09: `ROUTE_PARAMS`; 10: five controls).

## Operator round

All ★, with plan 09's Q1 and Q8 as written.

## Hand-overs

- **Phase 268:** the seams are `createReader(event)` in `projectDefaultLocale.ts`, `renderHtmlRoot` in `hooks.server.ts`, `projectId` in the root data, the resolution handle second in the sequence and the named-project handle before the default-locale handle.
- **Phase 270:** `PROJECT_RESOLUTION` is the mode's name for the Edge Functions; admin mailed links on the central host are undesigned (`/auth/confirm` is projectless-safe and claims nothing without a project).
- **Phase 271:** `[[project=uuid]]` and `listCallerProjects` are the seam SEAM-02 replaces.
- **Phase 273:** `host` mode is proven by unit tests and the live `project_for_host` test only.
