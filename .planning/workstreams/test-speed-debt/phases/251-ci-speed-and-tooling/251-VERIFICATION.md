---
phase: 251-ci-speed-and-tooling
verified: 2026-12-13T21:00:00Z
status: gaps_found
score: 5/6 must-haves verified
overrides_applied: 0
gaps:
  - truth: "The possibly-stale CI todos (chain-d-n1-planning-reference-scan, pre-commit-eslint-red-on-mjs-and-apps-docs, package-tests-outside-tsconfig-include) are checked and either closed as done or fixed"
    status: partial
    reason: "All three were checked. package-tests-outside-tsconfig-include was fixed and closed. The other two were re-measured, found not stale, and put back in pending with dated notes. Neither is closed or fixed, which is what the criterion asks for."
    artifacts:
      - path: ".planning/todos/pending/2026-09-02-chain-d-n1-planning-reference-scan.md"
        issue: "Still pending. hygiene-grep-report.sh --assert-clean fails by 780 occurrences in 170 files, so the scan cannot be chained into lint:check without a sweep first"
      - path: ".planning/todos/pending/2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs.md"
        issue: "Still pending with needs_decision: yes. The apps/docs abort is gone, but the .mjs scope is still red (.planning, .claude and scripts trees) and needs a scope ruling"
    missing:
      - "Either fix both todos (the reference sweep plus chaining the scan, and the .mjs scope ruling plus its fixes), or accept the deviation with an override (suggested below). Phase 253 SC3 already allows a todo to be put back when it carries its reason"
human_verification:
  - test: "Two consecutive main.yaml CI runs on the same yarn.lock"
    expected: "The first run's yarn-install 'Save the Yarn cache' step saves the cache (or the restore hits). The second run's 'Restore the Yarn cache' step reports cache-hit true in every installing job"
    why_human: "CI-only. No CI run was triggered from this workstream (SC1)"
  - test: "First main.yaml run with the consolidated sql-lint job"
    expected: "sql-lint is green, running check-seed, then the db:types drift check, then db:lint:sql, then supabase test db on one stack, inside its 30-minute limit. No supabase-tests or supabase-types-drift job appears"
    why_human: "CI-only (SC2)"
  - test: "First main.yaml run's e2e-visual job, and the next deploy/staging push"
    expected: "e2e-visual is green under timeout-minutes 15. Its wrapper exits 0 and restore.txt says 'restore: skipped (--no-restore)', and the same holds for the e2e-tests consent-free run. The next deploy/staging push carries the line"
    why_human: "CI-only (SC3 CI half; plan 07 --no-restore live check)"
  - test: "First main.yaml pull_request run"
    expected: "The lint job's 'yarn dedupe --check' and 'validate:links --check' steps are green. A Markdown-only change outside .planning/ starts a run"
    why_human: "CI-only. Both steps are proven green locally and their placement is held by mainWorkflowGates.test.ts"
---

# Phase 251: CI Speed and Tooling Verification Report

**Phase Goal:** CI does less repeated work, and the small tooling gaps the todos record are closed.
**Verified:** 2026-12-13
**Status:** gaps_found (one partial criterion, SC6; it looks intentional, and an override is suggested below)
**Re-verification:** No. This is the initial verification.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | The Yarn cache of main.yaml's installing jobs restores and saves | VERIFIED (static); CI proof owed | `.github/actions/yarn-install/action.yml` uses Corepack and `actions/cache/restore` and `actions/cache/save`, pinned by SHA. The key is `yarn-<os>-<arch>-hash(yarn.lock,.yarnrc.yml)`, and the save runs only on a miss after a successful install. All 6 installing jobs in main.yaml use it, as do docs.yml, release.yml and deploy.yml. No `setup-node cache:` or bare `yarn install` remains. The wiring is held by `local-actions.test.ts`, `mainWorkflowGates.test.ts` and `deploymentChecksWiring.test.ts`. The "two consecutive CI runs" are a human/CI item |
| 2 | Supabase-hosting jobs consolidated where they don't need a fresh stack, or each kept separate with a recorded reason | VERIFIED | `251-SUPABASE-JOBS.md` gives a verdict per job, with read-only evidence and a required-checks query. In main.yaml, `supabase-tests:` and `supabase-types-drift:` are gone. `sql-lint` runs `supabase start`, then check-seed, then `yarn db:types` and its diff, then `db:lint:sql`, then `supabase test db` (lines 270-375). e2e-tests, e2e-visual and dev-seed-integration stay separate, and the reasons are recorded |
| 3 | Markdown-only changes read by tests trigger CI; the e2e-visual timeout line runs in CI | VERIFIED (static); CI proof owed | `paths-ignore` is now only `.planning/**/*.md` plus `.env.example` on both triggers. `mainWorkflowGates.test.ts` holds this. e2e-visual keeps `timeout-minutes: 15`, and the pending todo says the next CI run closes it |
| 4 | Small gates | VERIFIED | `yarn dedupe --check` step (main.yaml:155, test-held, exit 0 locally). `.lintstagedrc.json` has `*.{css,json,md,sql}`. frontend `lint: eslint .` (plus 10 packages). The `require('svelte/store')` form is closed by `no-require-imports` and asserted in `eslint-store-guard.test.ts`. The project-scoped-query fixtures are in `scripts/tsconfig.json` include, the `@openvaa/repo-gates` lint script and the prettierignore negation. Docs scripts: `typecheck` runs `tsc -p scripts/tsconfig.json`. `validate:links --check` is in the lint job (main.yaml:183). `terraform-checks.sh find_roots` uses `find` at any depth (infra tests 1046/1046) |
| 5 | Repository hygiene | VERIFIED | `git ls-files .bg-shell` is empty and `.gitignore:23` has `.bg-shell/`. The root `glob` devDependency is gone. `apps/docs/vite.config.ts` has no browser/client project (-18 lines). `tsBuildInfoFile` is set in supabase-types, apps/frontend and apps/docs |
| 6 | Possibly-stale CI todos checked and either closed as done or fixed | PARTIAL, so FAILED | package-tests-outside-tsconfig-include is fixed (`tsconfig.test.json` in 8 packages) and closed. chain-d-n1 and pre-commit-eslint were re-measured and found not stale: one fails by 780 occurrences and the other has `needs_decision: yes`. Both are still pending with dated notes, so neither is closed nor fixed |

**Score:** 5/6

### Known deviation weighed: plan 07 `--no-restore`

`restore_wanted` (`e2e-run.sh:1073`) skips the restore only when `RESTORE=false`, and the default path still maps a failed restore to exit 9. `tests/README.md:13` limits the flag to "a run followed only by stopping the stack". main.yaml uses it on exactly 2 runs, consent-free (line 635) and e2e-visual (line 715). Each is the job's last wrapper run, before "Stop Supabase". The main E2E run keeps its restore, which the consent-free run needs. This is consistent and safe, and `mainWorkflowGates` holds it. It is a carry-over, not a roadmap criterion, so it is not a gap.

### Required Artifacts

| Artifact | Status | Details |
| -------- | ------ | ------- |
| `.github/actions/yarn-install/action.yml` | VERIFIED | Substantive (restore, install ×3, conditional save); 8 call sites across 4 workflows |
| `.github/workflows/main.yaml` | VERIFIED | Consolidated sql-lint, dedupe and links steps, narrowed paths-ignore, `--no-restore` ×2 |
| `scripts/tests/mainWorkflowGates.test.ts` | VERIFIED | +314 lines; part of scripts 357 passed / 1 skipped |
| `tests/tests/utils/e2eRunRestore.test.ts` | VERIFIED | Part of tests 581/581 |
| `packages/*/tsconfig.test.json` (8) | VERIFIED | Present; wired into the package typecheck scripts |
| `infra/scripts/terraform-checks.sh` find_roots | VERIFIED | Used by `validate` |
| `251-SUPABASE-JOBS.md` | VERIFIED | Per-job verdicts plus evidence |

### Behavioral Spot-Checks (re-run by the verifier)

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Workflows valid | `yarn lint:workflows` | actionlint found nothing in 4 workflows | PASS |
| Lockfile deduped | `yarn dedupe --check` | exit 0, nothing to dedupe | PASS |
| tests workspace units | `yarn test:unit:tests` | 27 files, 581 passed | PASS |
| scripts guards units | `yarn vitest run tests` (in `scripts/`) | 14 files, 357 passed / 1 skipped | PASS |
| infra units | `yarn test:unit:infra` | 29 files, 1046 passed | PASS |

### Full E2E run (inspected, not re-run)

In `tests/e2e-runs/251-final`, `wrapper-exit` 0 and there is no `VOID-host-suspend.txt`. `head` = 9e6d4e383, and `worktree-status.txt` is empty. `results.json` stats are expected 1029, unexpected 0, flaky 0, skipped 0, duration 48.2 min. 250-rebased-ref has 1029 expected at 49.9 min. `restore.txt` reads `restore: ok`. `git diff --name-only 9e6d4e383..HEAD -- . ':!.planning'` is empty, so the run covers the code tip.

### Requirements / Todo Coverage

17 todos in `.planning/todos/completed/` carry `resolves_phase: 251`. Three stay pending: e2e-visual waits on CI by design, and chain-d-n1 and pre-commit-eslint are the SC6 gap.

### Anti-Patterns Found

None. The phase's non-planning diff adds no TBD, FIXME, XXX, TODO or HACK markers and no planning-path references in comments. The only `.planning/` mentions are the paths-ignore glob, its test and the docs sentence describing it.

### Human Verification Required

These items are in the frontmatter `human_verification`, and all of them can only be proven in CI. They are:
1. Yarn cache hits across two consecutive runs.
2. The first green consolidated `sql-lint` run.
3. e2e-visual green within its 15-minute limit, with the `--no-restore` live check.
4. The dedupe and links steps green on the first PR run.

### Gaps Summary

There is one gap, SC6. Two of the three possibly-stale todos were checked properly but neither closed nor fixed. The phase recorded measured reasons: a 780-occurrence reference sweep, and a scope ruling marked `needs_decision: yes`. Phase 251's CONTEXT set "close as done if so", and the milestone (Phase 253 SC3) accepts a todo put back with its reason, so this looks intentional. The roadmap wording still asks for close-or-fix. To accept the deviation, add to this file's frontmatter:

```yaml
overrides:
  - must_have: "The possibly-stale CI todos (chain-d-n1-planning-reference-scan, pre-commit-eslint-red-on-mjs-and-apps-docs, package-tests-outside-tsconfig-include) are checked and either closed as done or fixed"
    reason: "All three checked; two found not stale and put back with dated, measured reasons (a 780-occurrence sweep; a needs_decision scope ruling), as Phase 253 SC3 permits"
    accepted_by: "<operator>"
    accepted_at: "<ISO timestamp>"
```

With that override the status becomes `human_needed`, because of the four CI-only items above.

---

_Verified: 2026-12-13_
_Verifier: Claude (gsd-verifier)_
