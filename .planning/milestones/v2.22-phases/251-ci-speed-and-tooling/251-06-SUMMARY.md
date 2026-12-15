---
phase: 251-ci-speed-and-tooling
plan: 06
subsystem: ci
tags: [ci, yarn-cache, supabase, consolidation, workflow-gates]
requires: [251-05]
provides:
  - "a unit rule holding every installing job of main.yaml, docs.yml, release.yml and deploy.yml to ./.github/actions/yarn-install"
  - "sql-lint hosts the seed check, the types drift check and pgTAP on its one stack"
  - "per-job verdicts for the Supabase-hosting jobs (251-SUPABASE-JOBS.md)"
affects: [.github/workflows/main.yaml]
tech-stack:
  added: []
  patterns: ["workflow rule with standing planted-copy negative controls in the same describe"]
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/251-ci-speed-and-tooling/251-SUPABASE-JOBS.md
  modified:
    - .github/workflows/main.yaml
    - scripts/tests/mainWorkflowGates.test.ts
    - packages/dev-seed/tests/rpcNullabilityGate.test.ts
    - scripts/tests/deploymentChecksWiring.test.ts
    - scripts/tests/ciStackPortsGate.test.ts
    - apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md
    - infra/README.md
  moved:
    - .planning/todos/completed/2026-12-02-yarn-cache-of-main-yaml-neither-restores-nor-saves.md
    - .planning/todos/completed/2026-09-03-consolidate-supabase-hosting-ci-jobs.md
decisions:
  - "CONSOLIDATE: main's branch protection requires no status check and its only ruleset rule is a Copilot review, so supabase-tests and supabase-types-drift fold into sql-lint"
  - "On sql-lint's shared stack the order is seed check, db:types and diff, db:lint:sql, pgTAP; types before lint so the generator sees the catalog as the migrations leave it"
  - "e2e-tests, e2e-visual and dev-seed-integration stay separate jobs"
metrics:
  duration: ~35 min
  completed: 2026-12-13
  tasks: 3
  commits: 5
requirements-completed: [SC-2]
---

# Phase 251 Plan 06: Yarn-cache reach and Supabase-job consolidation Summary

The Yarn cache fix was already in the tree (the yarn-install action, from akita `b40bbdd85` via the merge `db7eefe31`). A new rule in `mainWorkflowGates.test.ts` now holds every job that runs yarn in the four installing workflows to that action, after `setup-node`. The Supabase-hosting jobs have written verdicts. Branch protection on `main` requires no status check, so `supabase-tests` and `supabase-types-drift` were folded into `sql-lint`. That job now runs the seed check, the types drift check, the SQL lint and then pgTAP (last) on its one stack, with no paths-filter.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | 3d5384af3 | yarn-install rule across main.yaml, docs.yml, release.yml and deploy.yml, with two standing planted-copy controls |
| 1 | 2e4f4100c | yarn-cache todo closed (`resolves_phase: 251`), e2e-visual todo noted and left pending |
| 2 | fbfd7f4e3 | `251-SUPABASE-JOBS.md`: six verdicts, the read-only evidence, both API reads, `Decision: CONSOLIDATE` |
| 3 | a2211d6fb | sql-lint hosts the seed, drift and pgTAP steps; two jobs removed; three guard tests, the docs workflow table and infra/README updated |
| 3 | 604a3fa84 | consolidation todo closed (`resolves_phase: 251`) |

## Proofs

**Task 1**
- No existing test held main.yaml, docs.yml and release.yml to the action per job. `local-actions.test.ts` and `deploy-workflow.test.ts` hold the action and deploy.yml only. So I added the rule.
- RED (planted violation): in main.yaml I swapped `supabase-types-drift`'s install for `threeal/setup-yarn-action@v2`. The test failed with `main.yaml: names threeal/setup-yarn-action` and `main.yaml supabase-types-drift: runs yarn before, or without, ./.github/actions/yarn-install`. I then restored the file byte for byte.
- Standing controls in the describe: a planted copy for `sql-lint` (the swap) and one for `dependency-audit` (the install moved above `setup-node`). Each is named.
- The rule also asserts that `node-engine-range-negative-control` has steps and runs no yarn, so it falls outside the rule by construction.
- GREEN: 12/12. `grep -rq setup-yarn-action .github/workflows` finds nothing. `yarn lint:workflows`: actionlint found nothing.

**Task 2**
- `GET .../branches/main/protection/required_status_checks` returned 200 with `contexts: []` and `checks: []`.
- `GET .../rules/branches/main` returned 200 with one rule, `copilot_code_review`.
- Decision: CONSOLIDATE.

**Task 3**
- RED, with the tests updated and main.yaml unchanged:
  - rpcNullabilityGate: 1 failed / 8 passed. "diffs them PATH-SCOPED" failed on `sql-lint`.
  - repo-gates: 4 failed / 29 passed. Stack-job list `expected [ 'supabase-tests', 'sql-lint', …(4) ] to deeply equal [ 'sql-lint', …(3) ]`; seed check `expected -1 to be greater than 35`; finding/no-filter `expected false to be true`; pgTAP `expected -1 to be greater than 6`.
- GREEN after the workflow edit:
  - rpcNullabilityGate: 9/9.
  - `yarn workspace @openvaa/repo-gates test:unit`: 352 passed, 1 skipped.
  - `yarn test:unit:infra`: 29 files, 1046 tests.
  - `yarn lint:workflows`: 0.
  - `validate:links --check`: 0 findings.
- Checks on the job: `grep -c '^  supabase-types-drift:' main.yaml` gives 0, `sql-lint` has no `dorny/paths-filter`, and `supabase test db` is its last run before `supabase stop`.
- `ciStackPortsGate` now compares the stack-job list exactly (`toEqual`) rather than with `arrayContaining`, so a lost or added stack job is red.

**Overall:** `yarn test:unit` exited 0 (27/27 turbo tasks; infra 1046).

## Deviations from Plan

**1. [Rule 1 - Ordering] Types drift before the SQL lint, not after it**
- The plan's order was start, seed, `db:lint:sql`, `db:types` and diff, pgTAP.
- `supabase db lint` enables plpgsql_check to lint. Regenerating the types first means the generator sees the catalog exactly as the migrations leave it, whatever the linter does to it.
- Both steps read, so the order costs nothing. The lint step therefore also got `if: ${{ !cancelled() }}`, so a drift failure does not hide it.
- The test asserts the seed check before the lint and pgTAP after both.

**2. [Rule 2 - Docs] Two docs that named the removed jobs**
- The docs workflow table (`developers-guide/contributing/workflows/+page.md`) lost the two rows, and its `sql-lint` row now describes all four checks.
- `infra/README.md`'s check-seed row now names `sql-lint`.

**3. [Rule 2 - Guard strength] ciStackPortsGate exact list**
- `arrayContaining` could not go red when a job was removed, so the stack-job list is now compared exactly.

## Coordination check

`git log $(git merge-base HEAD <b>)..<b>` on main.yaml and the four test files:
- origin/feat/voter-production-readiness, origin/feat/admin-content-editing, origin/akita-ship-wip, origin/feat/v2.18-contestant-production, origin/gsd/from-deployment-terraform-supabase: 0 commits.
- Local gsd/from-deployment-terraform-supabase: absent.
- origin/deploy/staging: 10 deploy-snapshot commits, the same snapshots plan 05 recorded. Nothing to coordinate.

## CI evidence still owed (named in the todos)

- Yarn cache: a restore hit in each installing job on the second of two consecutive main.yaml runs.
- sql-lint: green with every step run. Its measured duration replaces the 5-min estimate in its timeout comment (30 min stands).
- e2e-visual: green under its 15-minute limit; the next deploy/staging push carries the line. That todo stays pending, with its note.

## Notes

- `.claude/scripts/audit-skill-drift.sh` reports 6 drifted skills. This drift predates this plan, and no skill names the removed jobs. Out of scope.
- No E2E run (no test-infrastructure change). STATE.md and ROADMAP.md were not touched, per the orchestrator.

## Self-Check: PASSED

All five commits and the four todo/verdict files exist; `yarn test:unit` exit 0.
