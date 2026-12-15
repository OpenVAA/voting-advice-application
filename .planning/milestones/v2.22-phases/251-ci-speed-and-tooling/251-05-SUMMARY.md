---
phase: 251-ci-speed-and-tooling
plan: 05
subsystem: ci / infra
tags: [ci, paths-ignore, docs, link-check, terraform, discovery]
requires: [251-04]
provides:
  - "main.yaml runs on Markdown-only changes outside .planning/"
  - "validate:links --check step in the lint job"
  - "terraform-checks.sh validate discovers roots by their .tf files, at any depth"
affects: [.github/workflows/main.yaml, infra/scripts/terraform-checks.sh]
tech-stack:
  added: []
  patterns: ["trigger paths-ignore asserted by a line-based slice of the `on:` block"]
key-files:
  created: []
  modified:
    - .github/workflows/main.yaml
    - scripts/tests/mainWorkflowGates.test.ts
    - infra/scripts/terraform-checks.sh
    - infra/scripts/terraform-checks.test.ts
  moved:
    - .planning/todos/completed/2026-09-14-markdown-only-changes-can-break-tests-but-never-trigger-ci.md
    - .planning/todos/completed/2026-10-01-docs-link-check-on-pull-requests.md
    - .planning/todos/completed/2026-12-02-183-in-23-validation-glob-depth.md
decisions:
  - "main.yaml ignores only `.planning/**` (plus the two .env.example entries); Markdown elsewhere triggers it"
  - "Terraform roots are the directories outside infra/modules holding a .tf file; tests/ is not excluded because no tests directory holds a .tf file"
metrics:
  duration: ~25 min
  completed: 2026-12-13
  tasks: 3
  commits: 3
requirements-completed: [SC-4]
---

# Phase 251 Plan 05: CI reach fixes Summary

A Markdown-only change now runs main.yaml, so the unit tests that read Markdown run on it. Only `.planning/` is still ignored. The lint job runs the docs link check after `yarn lint:check`. The Terraform `validate` check now finds its roots by their `.tf` files at any depth, and it no longer counts a directory that has no `.tf` file. Each change was red first in a unit test.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | 06e2d33c1 | `paths-ignore` `**.md` replaced by `.planning/**` on both triggers, link-check step, two new describes in `mainWorkflowGates.test.ts` |
| 2 | dd2191acb | `find_roots` discovery in `terraform-checks.sh validate`, harness writes `main.tf`, two new cases, infra-validate comment |
| 3 | bbde4840b | three todos moved to completed with `resolves_phase: 251` and Resolution sections |

## Proofs

**Task 1**
- RED (before the main.yaml edit): `yarn workspace @openvaa/repo-gates test:unit mainWorkflowGates` showed 3 failed and 2 passed. Both trigger cases failed with `expected [ '**.md', '**/*/.env.example', …(1) ] to include '.planning/**'`. The link-check case failed with `expected -1 to be greater than 7`.
- GREEN: 5 / 5 passed.
- `grep -c '"\*\*.md"'` gives 0 and `grep -c '".planning/\*\*"'` gives 2.
- The command itself:
  - I appended `[x](/no-such-page)` to `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md`. `validate:links --check` then exited 1 with `[md-link] …+page.md:433 → Target not found: /no-such-page` (total findings 1).
  - After I reverted the page it exited 0 with 0 findings.
- `.planning` audit: `git grep -n "\.planning" -- '*.test.ts' '*.test.mjs' 'scripts/*.mjs' 'infra/scripts/*.sh'` found three kinds of hit, and none of them is a CI step that reads planning content:
  - comments;
  - path exclusions in the `assert-*` guards;
  - `build-push-image.sh` refusing a tree that holds `.planning/`. This is a deploy script, not a main.yaml step.
- `.claude/scripts/audit-skill-drift.sh` is the one `.claude` script in main.yaml, and it does not mention `.planning`.

**Task 2**
- RED (harness writing `main.tf`, script unchanged): `yarn test:unit:infra terraform-checks` showed 2 failed and 25 passed. The depth-4 root `infra/envs/prod/eu/aws` was not reached, and the `.tf`-less `infra/envs/staging/docs` got `init` and `validate` calls.
- GREEN: 27 / 27 passed. The full infra suite passed 29 files and 1046 tests.
- `grep -c 'infra/envs/\*/\*/' infra/scripts/terraform-checks.sh` gives 0. `bash -n` exits 0. shellcheck is not installed on the host.
- I ran the script on the real tree against a stub `terraform`. It printed `validated 8 roots`: infra/bootstrap, envs/example/{aws,dns-mail,supabase}, envs/scratch/supabase and envs/staging/{aws,dns-mail,supabase}. That is the same set the old glob reached.
- `find infra -path '*/tests/*' -name '*.tf'` is empty, so `tests/` is not excluded.

**Overall**
- `yarn lint:workflows` exited 0 after each workflow edit (`actionlint found nothing in 4 workflows`). The Docker image pulled this time, so the plan-01 fallback was not needed.
- Prettier and eslint pass on the touched files.
- `yarn test:unit` exited 0: 27/27 turbo tasks, frontend 12199 passed / 33 skipped, tests workspace 577, infra 1046.

## Coordination check

`git log $(git merge-base HEAD <b>)..<b>` was run on main.yaml, mainWorkflowGates.test.ts, terraform-checks.sh and its test:
- feat/voter-production-readiness, feat/admin-content-editing, akita-ship-wip, feat/v2.18-contestant-production: 0 commits.
- origin/feat/deployment-terraform-supabase and gsd/from-deployment-terraform-supabase: absent.
- origin/deploy/staging: 10 deploy-snapshot commits, the last on 2026-12-09 (phase 207 source). Its `terraform-checks.sh` and its test are byte-identical to this branch's before this plan. Its main.yaml is an older snapshot of this lineage, not a separate line of work, so there is nothing to coordinate. The next deploy snapshot carries these edits.

## Deviations from Plan

**1. [Rule 1] Test titles.** The `validate` missing-root cases said "when the glob does not reach it". They now say "when the discovery does not reach it". The `require_reached` message for `validate` now reads "…is missing or holds no .tf file." `plan-examples` keeps its glob and its wording.

**2. The plan-01 actionlint fallback was not used.** `yarn lint:workflows` ran in Docker and pulled its image.

There were no other deviations.

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| threat_flag: scan-coverage | .github/workflows/main.yaml | A push or pull request that touches only `.planning/` starts no run, so `secret-scan` does not scan it on that event. This includes the tree's non-Markdown planning files: json, sh, txt and tsv. Before, Markdown under `.planning/` was already unscanned, but a non-Markdown planning file did trigger a run. A pull request still scans every commit since its base on its next run that touches anything else. A push to `main` touching only `.planning/` is not scanned at all. This is recorded in the Markdown todo's Resolution; deciding whether to accept it is an operator decision. |

## Known Stubs

None.

## Self-Check: PASSED

The four modified files and the three moved todos exist. Commits 06e2d33c1, dd2191acb and bbde4840b are in `git log`.
