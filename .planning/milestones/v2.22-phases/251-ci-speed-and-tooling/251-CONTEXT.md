# Phase 251: CI Speed and Tooling - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning
**Mode:** Smart discuss, auto-answered (operator asked for low-attention work). Anything needing a product or hosting decision is deferred, not decided.

<domain>
## Phase Boundary

CI does less repeated work, and the small lint, format, typecheck and repository-hygiene gaps the todos record are closed. Base: this branch merged with `akita-ship-wip` at `42560169a`; the reference full run is `tests/e2e-runs/250-rebased-ref`.
</domain>

<decisions>
## Implementation Decisions

### CI speed
- The Yarn cache fix ports `deploy.yml`'s working Yarn steps (Corepack Yarn, `actions/cache` pinned by commit, an immutable install tried three times) into one composite action under `.github/actions/`, used by `main.yaml`'s installing jobs, `docs.yml`, `release.yml` and `deploy.yml`. Proof: `yarn lint:workflows` locally, plus the two-consecutive-runs evidence once a CI run happens; a CI run is not triggered from here (no PR is opened), so the todo closes on the static proof plus a note that the first CI run is the live check.
- Consolidating the Supabase-hosting jobs: research decides per job whether it can share one `supabase start` (same stack, no destructive step between) or must stay separate; a job that needs a fresh stack stays separate, recorded. If consolidation needs a CI run to prove, the change is made only where the static reasoning is airtight; otherwise the todo records the per-job verdict and stays open.
- Markdown-only changes that a unit test reads must trigger the tests that read them: widen the path filter, not the tests.
- Carry-overs from phase 250 (each under 1 min, cheap): an `e2e-run.sh --no-restore` flag for back-to-back local runs (C8, about 16 s a run), and queuing `admin-access` first in its phase (about 30 s of slack, 250-06 SUMMARY).

### Small gates
- Each gate is added only if the tree passes it at the time; a gate that the tree fails gets its fixes in the same plan, or the gate is deferred with the failure count recorded.
- Todos in scope (all `needs_decision: no`, worked on nowhere else): `2026-10-03-ci-yarn-dedupe-check-decision`, `2026-09-03-163-sql-in-lintstaged-prettier-glob`, `2026-08-22-frontend-lint-script-covers-only-src`, `2026-08-22-cjs-require-form-not-covered-by-store-guard`, `2026-09-07-typecheck-lint-and-format-the-project-scoped-query-fixtures`, `2026-10-03-docs-scripts-tsconfig-does-not-typecheck`, `2026-10-01-docs-link-check-on-pull-requests`, `2026-12-02-183-in-23-validation-glob-depth`, `2026-12-02-e2e-visual-timeout-line-not-yet-in-ci-or-staging` (closes with the first CI run; note only).

### Repository hygiene
- `2026-09-03-bg-shell-tracked`, `2026-10-03-root-glob-devdependency-has-no-importer`, `2026-10-03-remove-docs-vitest-browser-config`, `2026-08-28-153-tsbuildinfo-prevention-via-tsbuildinfofile`.
- Possibly stale, check first and close as done if so: `2026-09-02-chain-d-n1-planning-reference-scan`, `2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs`, `2026-08-23-package-tests-outside-tsconfig-include`.
- `2026-12-06-cross-spawn-waiver-recheck`: its date has passed; run its four checks (needs `npm view`, which reaches registry.npmjs.org) and close it.

### Proof
- Tooling changes are proven by the gate commands themselves (`yarn lint:check`, `yarn format:check`, `yarn typecheck`, `yarn lint:workflows`, `yarn test:unit`), each red first where a gate is new and the tree has a violation to show, then green.
- Targeted E2E only where a plan changes test infrastructure (`e2e-run.sh`, `playwright.config.ts`): one run of the affected project. The phase ends on one complete full run, judged against `250-rebased-ref`.

### Claude's Discretion
- Plan split and order; whether a borderline gate is worth adding.
</decisions>

<code_context>
## Existing Code Insights

- `.github/workflows/main.yaml` (jobs with `supabase start`: supabase-tests, sql-lint, dev-seed-integration, supabase-types-drift, e2e, e2e-visual), `deploy.yml` (the working Yarn cache), `docs.yml`, `release.yml`; job timeouts follow the rule at main.yaml:42.
- `yarn lint:workflows` validates the workflow files locally.
- Phase 250 measured CI: E2E 1931-2799 s, frontend validation 573 s, e2e-visual 319 s; wrapper start ~18 s and restore ~19 s twice per E2E job (250-RESEARCH.md).
</code_context>

<specifics>
## Specific Ideas

- Before touching a file, check it against `origin/feat/voter-production-readiness`, `origin/feat/admin-content-editing`, `origin/akita-ship-wip` and `origin/feat/v2.18-contestant-production`; workflow files in particular may be edited by the deployment workstream.
- Closed todos move to `.planning/todos/completed/` with `resolves_phase: 251`, keeping their `triage:` block.
</specifics>

<deferred>
## Deferred Ideas

- Running the perm datasets in parallel (one dev server per project): its own phase, needs an operator go-ahead.
- The environment's saved setup script is older than `.claude/cloud-environment/setup.sh` (its `openvaa-stack-up` writes retired key names): an operator action in the environment settings, not a repository change.
</deferred>
