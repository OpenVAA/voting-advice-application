---
phase: 251-ci-speed-and-tooling
reviewed: 2026-12-13T20:50:43Z
depth: deep
files_reviewed: 86
files_reviewed_list:
  - .bg-shell/manifest.json
  - .github/workflows/main.yaml
  - .gitignore
  - .lintstagedrc.json
  - .prettierignore
  - .yarnrc.yml
  - apps/docs/package.json
  - apps/docs/scripts/generate-navigation-config.test.ts
  - apps/docs/scripts/tsconfig.json
  - "apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md"
  - apps/docs/tsconfig.json
  - apps/docs/vite.config.ts
  - apps/frontend/eslint.config.mjs
  - apps/frontend/package.json
  - apps/frontend/scripts/flatten-current-codemod.mjs
  - apps/frontend/src/lib/_guards/eslint-store-guard.test.ts
  - apps/frontend/tsconfig.json
  - infra/README.md
  - infra/scripts/terraform-checks.sh
  - infra/scripts/terraform-checks.test.ts
  - package.json
  - packages/README.md
  - packages/app-shared/package.json
  - packages/app-shared/tsconfig.test.json
  - packages/argument-condensation/package.json
  - packages/argument-condensation/tests/condensation/condenseQuestions.test.ts
  - packages/argument-condensation/tests/condensation/condenserIntegration.test.ts
  - packages/argument-condensation/tsconfig.test.json
  - packages/core/package.json
  - packages/core/src/id/compareIds.test.ts
  - packages/core/tsconfig.test.json
  - packages/data/package.json
  - packages/data/src/core/dataObject.test.ts
  - packages/data/src/objects/election/election.test.ts
  - packages/data/src/objects/entities/variants/alliance.test.ts
  - packages/data/src/objects/entities/variants/organization.test.ts
  - packages/data/src/objects/nominations/variants/allianceNomination.test.ts
  - packages/data/src/objects/questions/base/questionAndCategoryBase.test.ts
  - packages/data/src/root/dataRoot.test.ts
  - packages/data/src/testUtils/testData.ts
  - packages/data/src/utils/order.test.ts
  - packages/data/tsconfig.test.json
  - packages/dev-seed/package.json
  - packages/dev-seed/scripts/download-portraits.ts
  - packages/dev-seed/tests/assertDeclaredBinariesGate.test.ts
  - packages/dev-seed/tests/assets.test.ts
  - packages/dev-seed/tests/ciDockerImageBuildGate.test.ts
  - packages/dev-seed/tests/determinism.test.ts
  - packages/dev-seed/tests/integration/default-template.integration.test.ts
  - packages/dev-seed/tests/latent/gaussian.test.ts
  - packages/dev-seed/tests/latent/latentEmitter.test.ts
  - packages/dev-seed/tests/latent/loadings.test.ts
  - packages/dev-seed/tests/latent/project.test.ts
  - packages/dev-seed/tests/projectScopedContaminationIsolation.test.ts
  - packages/dev-seed/tests/projectScopingGate.test.ts
  - packages/dev-seed/tests/rpcNullabilityGate.test.ts
  - packages/dev-seed/tests/supabaseAdminClient.test.ts
  - packages/dev-seed/tests/template/latent.schema.test.ts
  - packages/dev-seed/tests/template/linkSentinels.test.ts
  - packages/dev-seed/tests/template/permittedKeys.test.ts
  - packages/dev-seed/tests/templates/base.test.ts
  - packages/dev-seed/tests/templates/nominations-override.test.ts
  - packages/dev-seed/tests/turboBuildInputsGate.test.ts
  - packages/dev-tools/package.json
  - packages/filters/package.json
  - packages/filters/tsconfig.test.json
  - packages/llm/package.json
  - packages/llm/tsconfig.test.json
  - packages/matching/package.json
  - packages/matching/tests/preferenceOrder.test.ts
  - packages/matching/tsconfig.test.json
  - packages/question-info/package.json
  - packages/question-info/tsconfig.test.json
  - packages/supabase-types/tsconfig.json
  - scripts/fixtures/project-scoped-queries/outside-boundary.clean.fixture.ts
  - scripts/fixtures/project-scoped-queries/outside-boundary.violation.fixture.ts
  - scripts/fixtures/project-scoped-queries/violation.fixture.ts
  - scripts/package.json
  - scripts/tests/ciStackPortsGate.test.ts
  - scripts/tests/deploymentChecksWiring.test.ts
  - scripts/tests/mainWorkflowGates.test.ts
  - scripts/tsconfig.json
  - tests/README.md
  - tests/playwright.config.ts
  - tests/scripts/e2e-run.sh
  - tests/tests/utils/e2eRunRestore.test.ts
findings:
  critical: 0
  warning: 3
  info: 3
  total: 6
status: issues_found
---

# Phase 251: Code Review Report

**Reviewed:** 2026-12-13T20:50:43Z
**Depth:** deep
**Files Reviewed:** 86
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

Scope: `git diff 14f546f89..HEAD` with `.planning/` and `yarn.lock` left out. That covers the consolidation of `supabase-tests` and `supabase-types-drift` into `sql-lint`, the `paths-ignore` change, the `yarn dedupe --check` and `validate:links --check` steps, the `--no-restore` wrapper flag and its CI wiring, the `admin-access` queue entry, the `terraform-checks.sh` root discovery, the per-package `tsconfig.test.json` and `eslint .` scripts, and the lint fixes.

Verified locally:
- `yarn dedupe --check` passes.
- `validate:links --check` passes: 227 files, 0 findings.
- Typecheck of core, data, matching, filters and app-shared, including the new test configs, passes.
- `eslint .` passes for core, data and matching.
- `tsc -p apps/docs/scripts/tsconfig.json` passes and reaches `mdsvex.config.js`, because `allowJs`/`checkJs` are inherited.
- `mainWorkflowGates`, `deploymentChecksWiring`, `ciStackPortsGate`, `rpcNullabilityGate` and `ciDockerImageBuildGate` all pass (65 tests).
- `restore_wanted` is correct under `set -u`, because `IDP_STARTED` is initialised.
- `e2e-timing.mjs` handles a `restore.txt` whose only line is `restore: skipped`.
- The new `find_roots` reaches the same 8 roots as the old glob.
- No stale `supabase-tests` / `supabase-types-drift` references remain outside `.planning/`.

The main concern is how the consolidated `sql-lint` job behaves when one of its checks fails. pgTAP, the seed check, the types-drift check and the SQL lint are now cut off by any failure of a check that runs before the stack starts. Their place is taken by a cascade of misleading errors, and the drift error tells the reader to commit a truncated file. No change in scope can turn a red build green, so there are no critical findings.

## Warnings

### WR-01: sql-lint, where a pre-stack check failure skips `supabase start` and every stack check then fails with a misleading cause

**File:** `.github/workflows/main.yaml:300-375` (Start Supabase at 319, the `!cancelled()` steps at 326-373)
**Issue:** "Start Supabase" has no `if:`, so it keeps the default `success()`. Suppose any of these fails: `check:schema-equivalence`, the bootstrap check, the contestant-access check, or the `psql` guard. A migration written without its `schema/` edit is a common case. Then the stack is never started, yet the seed check, `yarn db:types`, the drift assertion, `yarn db:lint:sql` and pgTAP all run, because they use `if: ${{ !cancelled() }}`. Each one fails on a refused connection and reports a wrong cause:
- The seed check prints `check-seed.sql exited 2 on the seeded stack; expected 3`.
- `generate` is `supabase gen types ... > src/database.ts && prettier ...`. The shell truncates `database.ts` before `supabase` fails, so the drift step reports drift and tells the reader to "Commit the regenerated file". That file is now empty.
- pgTAP never actually runs.

Before the merge, pgTAP had a job of its own whose verdict did not depend on the schema-equivalence check. Now one routine failure takes away four independent verdicts. The job header (around line 262) says "The seed, drift and pgTAP steps run even when an earlier step failed, so one failure does not hide another". That holds only once the stack is up.
**Fix:** Start the stack whatever happened before it, and gate the stack steps on whether the stack actually started:
```yaml
      - name: "Start Supabase"
        id: stack
        if: ${{ !cancelled() }}
        working-directory: apps/supabase
        run: supabase start

      - name: "Run the seed check against the seeded stack (it must report every finding)"
        if: ${{ !cancelled() && steps.stack.outcome == 'success' }}
        # ... the same for db:types, the drift assertion, db:lint:sql and pgTAP
```
Add an assertion to `scripts/tests/deploymentChecksWiring.test.ts` so the condition cannot drift back.

### WR-02: `paths-ignore` still skips CI for `.env.example`-only changes, though CI gates read those files

**File:** `.github/workflows/main.yaml:21-26, 35-38`
**Issue:** The rewritten rationale says only files "which no CI step reads" are ignored. Several gates do read `.env.example` and `**/*/.env.example`:
- `assert:env-names-current` (`node scripts/assert-env-names-current.mjs .env.example apps/supabase/supabase/functions/.env.example`)
- `assert:env-pair-registry`
- `assert:edge-function-env`
- `scripts/tests/deploymentTemplates.test.ts`, `analyticsEnvTemplates.test.ts` and `envNamesCurrent.test.ts`
- the E2E jobs (`cp .env.example .env`, `cp apps/supabase/supabase/functions/.env.example ...`)

A commit that touches only an `.env.example` produces no run, so a push of one to `main` is never checked. The file's own comment notes that "a missing run reads like a passing one". The new `mainWorkflowGates.test.ts` trigger test checks only the `.md` entries, so this gap is not covered.
**Fix:** Drop the two `.env.example` entries from both triggers, so `paths-ignore` holds only `.planning/**/*.md`. Extend the trigger test to `expect(triggerPathsIgnore(trigger)).toEqual(['.planning/**/*.md'])`, and update the `ci-evidence/**` comment and the workflows docs page, which still name `.env.example`.

### WR-03: Historical narrative in the `sql-lint` timeout comment (CLAUDE.md comment hygiene)

**File:** `.github/workflows/main.yaml:272-273`
**Issue:** `# Slowest observed CI run 3 min 49 s, before the seed, drift and pgTAP checks joined it; with them an estimate of about 5 min until a CI run measures it.` This describes how the job came to be ("before ... joined it"), which CLAUDE.md § Comment Hygiene forbids. It also leaves the workflow-wide timeout rule (line 43: "1.5 times its slowest observed CI run") resting on an estimate.
**Fix:** State the current basis only, for example `# Timeout basis: about 5 min estimated for the combined steps; replace with the slowest observed run once one is measured.` Better, record the first green combined run's time and drop the estimate.

## Info

### IN-01: `find_roots` treats every non-module directory with a `.tf` file as a root

**File:** `infra/scripts/terraform-checks.sh:73-78`
**Issue:** Today the discovery matches the old glob exactly (8 roots). Two future layouts would break it:
- a `terraform test` helper module (`<root>/tests/setup/main.tf`, a common pattern)
- a local child module inside a root (`infra/envs/<env>/<root>/modules/x`)

Either would be picked up as a root and run through `init -lockfile=readonly`. That fails, because the directory has no lock file, and the error reads like a broken root.
**Fix:** Exclude `*/tests/*` and `*/modules/*` in the `find`, or require a `.terraform.lock.hcl` next to the `.tf` files. Add a `terraform-checks.test.ts` case with a `tests/setup/main.tf` fixture.

### IN-02: `examples/` and `tools/` of data and matching are now linted but still not type-checked

**File:** `packages/data/tsconfig.test.json:12`, `packages/matching/tsconfig.test.json:12`
**Issue:** `lint` became `eslint .`, but the new test configs include only `src/**/*` (data) and `src/**/*`, `tests/**/*` (matching). So `packages/data/examples/example.ts`, `packages/data/tools/exportTestData.ts` and `packages/matching/examples/example.ts` are covered by no typecheck. The matching example is the debugging entry point CLAUDE.md names. It runs through `tsx`, so type errors there stay silent.
**Fix:** Add `examples/**/*` and `tools/**/*` to `include` in those two `tsconfig.test.json` files, where the directories exist.

### IN-03: The stack-ordering gate allows a missing `db:types` / `db:lint:sql` step

**File:** `scripts/tests/deploymentChecksWiring.test.ts:208-214`
**Issue:** `expect(pgtap).toBeGreaterThan(runs.indexOf('yarn db:lint:sql'))` and the `db:types` assertion still pass when that step is absent, because `indexOf` then returns `-1`. Today `rpcNullabilityGate.test.ts` separately requires `run: yarn db:types`, so in practice only a lint step deleted from `sql-lint` would get past this test.
**Fix:** Assert that each index is `>= 0` before comparing positions.

## Fixes

Applied 2026-12-13, one commit per finding, each test made red before its fix where a test applies.

| Finding | Commit | Change |
| --- | --- | --- |
| WR-01 | `25830623c` | "Start Supabase" has `id: stack` and `if: ${{ !cancelled() }}`; the seed, `db:types`, drift, `db:lint:sql` and pgTAP steps use `if: ${{ !cancelled() && steps.stack.outcome == 'success' }}`. The job header says so. `deploymentChecksWiring.test.ts` asserts both conditions for every step between start and stop. |
| WR-02 | `1dacec05c` | Both triggers' `paths-ignore` is now `.planning/**/*.md` only; the trigger test asserts the whole list with `toEqual`; the rationale comment and the workflows docs page no longer exclude `.env.example`. |
| WR-03 | `de1811697` | The `sql-lint` timeout comment states its basis (an estimate of about 5 min for the combined steps, to be replaced by the slowest observed run) without the history. No test applies. |
| IN-03 | `1d09984a0` | The pgTAP-order test asserts `indexOf >= 0` for `yarn db:lint:sql` and `yarn db:types` before comparing; deleting the lint step from `sql-lint` reddens it. |
| IN-01 | `91037b0f5` | `find_roots` excludes `*/modules/*` and `*/tests/*`; a new `terraform-checks.test.ts` case with `infra/bootstrap/tests/setup` and `infra/envs/staging/aws/modules/network` fixtures. The repository still yields the same 8 roots. |

**IN-02 left open.** Adding `examples/**/*` and `tools/**/*` to the data and matching `tsconfig.test.json` widens the typecheck to scripts that have never been type-checked under these configs, so it may surface errors that need code changes outside this review's scope, and those directories' run-time contract (`tsx`) differs from the packages' test contract. It belongs in a plan of its own that measures the result first.

Gates after the fixes: `yarn lint:workflows`, `scripts/tests` (359 passed, 1 skipped), `yarn test:unit:infra` (1047 passed), `yarn lint:check` and `yarn format:check` all green.

---

_Reviewed: 2026-12-13T20:50:43Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
