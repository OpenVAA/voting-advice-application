---
phase: 260-configuration-audit
plan: 01
subsystem: planning-research
tags: [multi-tenant, configuration, audit, CFG-01]
requires: []
provides:
  - classified configuration table (CFG-01)
  - completeness check script
affects: [265, 267, 268, 269, 270]
tech-stack:
  added: []
  patterns: [dependency-free Node check that enumerates surfaces from the tree]
key-files:
  created:
    - .planning/research/multi-tenant/CONFIG-AUDIT.md
    - .planning/research/multi-tenant/config-audit-check.mjs
  modified: []
decisions:
  - Bank-ID enablement is already expressible and enforced through contestantApp.servedEntityTypes; Phase 267 adds no key
  - LLM_OPENAI_API_KEY is the only class (c) item; no per-project secret store this milestone
  - ANALYTICS_FLUSH_INTERVAL_MS is class (b)
  - The survey link and the instance/ texts need no move; every message key is already overridable per project
metrics:
  completed: 2026-12-13
  tasks: 3
  files: 2
---

# Phase 260 Plan 01: Configuration audit Summary

A classified table of every configuration input in the tree (86 rows) and a dependency-free check that proves the table is complete, seen failing on a planted name on each of the seven surfaces.

## Conclusions (CONFIG-AUDIT.md § 1)

1. 86 rows: 21 per project (a), 64 deployment-wide (b), 1 per project and secret (c). 76 names come from the tree, 10 are hand-added `derived` rows.
2. P1 items and owners: the two analytics modes, `admin.email` with the per-project admin contact, the bank-ID switch and the mail display name (Phase 267, the display name with 270); the locale subset (268); colours, font and the `logo` key (269 with v2.20); the mail reply-to (270); the branding group (v2.20).
3. Two P2 items for the operator (plan 260-02): a switch that turns analytics off entirely for one project, and a switch that says whether a project's admins may use the LLM features. Both are size S.
4. One (c) item: `LLM_OPENAI_API_KEY`. No per-project secret store exists this milestone; every project keeps using the deployment's key.
5. Bank-ID enablement: **Yes**, already expressible through `contestantApp.servedEntityTypes`. It is stored, the screens follow it, and `identity-callback` refuses a registration the project does not allow.
6. AUDIT § 12.3's nine: five confirmed, two confirmed in part (mail display name and reply-to; v2.20 branding), two rejected (`ANALYTICS_FLUSH_INTERVAL_MS` is (b); the survey link and `instance/` texts are already per project).
7. No tenant-facing text bypasses the stored `translationOverrides`. What a project cannot change today is build-time assets and theme.
8. Completeness command: `node .planning/research/multi-tenant/config-audit-check.mjs` (exit 0 on this tree).

## Control record

All plants were made in a throwaway worktree under the session scratchpad and checked with `--root`. None was made in the main tree.

| # | Surface or control | Exit seen | Finding | Exit after removal |
|---|---|---|---|---|
| 1 | frontend-env plant | 1 | MISSING frontend-env PLANTED_AUDIT_VAR | 0 |
| 2 | edge-env plant | 1 | MISSING edge-env PLANTED_AUDIT_VAR | 0 |
| 3 | task-env plant | 1 | MISSING task-env PLANTED_AUDIT_VAR | 0 |
| 4 | static plant | 1 | MISSING static plantedAuditKey | 0 |
| 5 | deployment-settings plant | 1 | MISSING deployment-settings planted_audit_column | 0 |
| 6 | instance plant | 1 | MISSING instance instance/planted-input | 0 |
| 7 | other-env plant | 1 | MISSING other-env PLANTED_AUDIT_VAR | 0 |
| 8 | stale row in the table | 1 | STALE frontend-env NO_SUCH_AUDIT_VAR | 0 |
| 9 | read inside comments (extra) | 0 | none, as intended | 0 |
| 10 | computed `Deno.env.get(n)` (extra) | 1 | DYNAMIC-READ edge-env | 0 |
| 11 | source file deleted (extra) | 2 | ENUMERATION-ERROR | 0 |

The baseline `--list --root <worktree>` equalled `--list`. The worktree was removed and pruned. `git status --porcelain -- apps packages tests infra instance .env.example` prints nothing.

## Unobserved

- The downstream repository's `instance/` and `infra/envs/`.
- Every value held only in the parameter store, a `terraform.tfvars` or the root `.env`; whether a deployment's `SMTP_FROM` already carries a display name.
- The identity provider's own settings.
- The v2.20 code (BRAND, FRONT, PAGES, OG, ANLT) and the review-branch changes (XC-4, SRV-1, XC-56): not on this branch.
- adapter-node's reading of the five proxy and timeout variables (a dependency; those rows say `unread`).
- Run-time behaviour: nothing was started, no E2E run was made.

## Deviations from Plan

- The enumerator found one name the plan did not foresee, `VITEST` (`apps/frontend/vitest.config.ts:10`, on `other-env`). It has a row, class (b).
- A fourth Edge Function, `contestant-admin`, exists and is enumerated; it adds `IDENTITY_MATCH_MASK`.
- Three controls were added beyond the plan's eight (rows 9 to 11).
- The script adds two finding kinds the plan did not list: an exit-2 when its two comment strippers disagree, and DYNAMIC-READ for any `Deno.env` use that is not `get('<literal>')`.
- No commit, no STATE/ROADMAP/REQUIREMENTS edit, as instructed.

## Open for plan 260-02

The operator chooses among the two P2 items, and confirms the P3 placement of the (c) item.

## Self-Check: PASSED

Both files exist; the check exits 0; no worktree named `260-controls` remains; no product file differs from HEAD. No commits were made by design.
