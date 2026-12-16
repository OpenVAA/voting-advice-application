---
phase: 254-milestone-code-debt
plan: 03
subsystem: tooling
tags: [supabase, lint-schema, typecheck, matching, ci, workflow]
requires: [254-02]
provides:
  - "resolveDatabaseUrl: lint-schema names the database it lints, fails on a blank DATABASE_URL, never prints the password"
  - "data's examples/ and tools/ and matching's examples/ in each package's typecheck; matching's example runs again"
  - "The CI failure step prints the run's own functions log, pinned by the workflow test"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["a script's env resolution in a small tested module under scripts/lib, the script printing its notice on stderr"]
key-files:
  created:
    - apps/supabase/scripts/lib/databaseUrl.mjs
    - apps/supabase/scripts/databaseUrl.test.ts
    - .planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/deferred-items.md
  modified:
    - apps/supabase/scripts/lint-schema.mjs
    - packages/data/tsconfig.test.json
    - packages/matching/tsconfig.test.json
    - packages/matching/examples/example.ts
    - .github/workflows/main.yaml
    - infra/scripts/main-e2e-workflow.test.ts
    - .planning/todos/pending/2026-12-13-lint-schema-silent-database-url-default.md
decisions:
  - "lint-schema keeps the local default for an unset DATABASE_URL and names it on stderr; a blank value exits 1 naming the variable. CLAUDE.md and the CI step are unchanged."
  - "The CI failure step prints only tests/e2e-runs/ci/idp-functions.log: it runs before the consent-free run, so that run's log does not exist yet, and the upload step (if: always()) keeps both run directories"
  - "matching's example imports from ../src, so it runs without a build"
requirements-completed: [SC-1]
metrics:
  duration: "~25 min"
  completed: 2026-12-14
---

# Phase 254 Plan 03: lint-schema target, examples typecheck, CI functions log Summary

**Three tooling fixes, each with a test that was red first:**

- `lint-schema.mjs` resolves its database through `resolveDatabaseUrl`. It names the target on stderr, fails on a blank `DATABASE_URL`, and never prints the password.
- data's `examples/` and `tools/` and matching's `examples/` are now type-checked, and matching's example has been brought up to date with the current types and runs again.
- The CI failure step prints the run's `idp-functions.log`. Before, it printed `docker logs` of a fresh container.

## Tasks

### Task 1: lint-schema names the database it lints (`880f93857`, `3a858b347`, `748ea37fd`, `774c2a350`)

- **Red, then green:** `apps/supabase/scripts/databaseUrl.test.ts` was red with the module missing and is green now, 5 cases: unset, three blank values, set.
- **Unset:** the script falls back to the local stack and prints `DATABASE_URL is unset; linting the local stack's database at 127.0.0.1:54322/postgres`.
- **Blank:** `DATABASE_URL=` exits 1 with `DATABASE_URL is set but blank: ...` before it contacts any database. Checked by hand.
- **Set:** the URL is used unchanged, and the notice names `host:port/database` only.
- **Overlap:** the edit in `lint-schema.mjs` stays inside the import block and the old line 28, plus the cannot-connect message (see deviation 1). It does not touch the allow-list hunk near line 46 that v2.21 and multi-tenant change.
- **Todo:** the todo carries its `## Resolution (phase 254, 2026-12-14)` note.

### Task 2: examples/ and tools/ are type-checked (`0381e5605`)

- **Includes:** data's `tsconfig.test.json` now includes `examples/**/*` and `tools/**/*`, and matching's includes `examples/**/*`.
- **Red:** with the wider includes, `yarn workspace @openvaa/matching typecheck` failed with exactly the two errors in RESEARCH § 3a, `(30,9) matchableQuestions` and `(70,38) .entity`. data was green; `--listFilesOnly` shows that both of its files are included.
- **Fix:** the example now uses `questions` and `target`. It has no cast, no `any` and no `@ts-expect-error`.
- **Green:** both typechecks and matching's lint pass. `cd packages/matching && npx tsx examples/example.ts` prints both match tables, including the submatch rows.
- **Build inputs:** unchanged. tsup's entry is `src/index.ts`, and both packages' `tsconfig.json` still include only `src/**/*`.

### Task 3: the CI failure step prints the run's functions log (`263c6a13a`)

- **Pin test, changed first:** the rule is renamed `functions-log-on-failure`.
  - It reads the run directory from the E2E run step's `--run-dir`, and the log's file name from the line in `e2e-run.sh` that writes it.
  - It requires a `cat` of `<run-dir>/idp-functions.log` under `if: failure()`, between "Run E2E tests" and "Stop Supabase".
  - It reports a `docker logs` of the edge container as a violation.
  - Two new mutation cases: the log step printing the container instead, and the run step writing another run directory.
- **Red:** against the old step, 6 cases failed.
- **Green:** with the new step, "Print the run's functions log", `test -f tests/e2e-runs/ci/idp-functions.log && cat ... || echo "The run wrote no functions log (...)"`. `yarn test:unit:infra` passes 1050/1050, and `yarn lint:workflows` is clean.
- **Decided in the plan:** the step does not print `tests/e2e-runs/ci-consent-free/idp-functions.log`. It runs right after "Run E2E tests" and before "Run the consent-free analytics E2E tests", so that file does not exist yet. "Upload the E2E run directory" (`if: always()`) uploads both `ci/` and `ci-consent-free/`, which keeps the consent-free run's log.

## Verification

- `yarn workspace @openvaa/supabase test:unit` passes 1802/1802, and its `databaseUrl` file passes 5/5.
- `! DATABASE_URL= node apps/supabase/scripts/lint-schema.mjs` holds: the script exits 1.
- Unset, `lint-schema.mjs` runs against the local stack: 0 errors, 3 warnings (pre-existing).
- `yarn workspace @openvaa/data typecheck` and `yarn workspace @openvaa/matching typecheck` are green, and so is `yarn workspace @openvaa/matching lint`.
- Matching's unit tests pass 67/67 and data's 341/341.
- `yarn test:unit:infra` passes 1050/1050, and `yarn lint:workflows` finds nothing.
- `yarn assert:unit-coverage` reports 0 violations.
- Prettier is clean on every touched file.

## E2E (D-16)

No run was made. No E2E project is served by these files: a schema linter and its module, two typecheck configs and a standalone example, and a CI step with its pin test. None is a route, helper, spec or fixture.

**Test-count deltas against `253-final` plus 254-01 and 254-02: 0 in every project, no title pins changed.** The running expectation stays 1034.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Security] The cannot-connect message printed the whole DATABASE_URL**
- **Found during:** Task 1.
- **Issue:** `ensurePostgresAvailable` printed `DB_URL` in full, so a set URL's password reached stderr. That undercuts T-254-05, under which the script prints only `host:port/database`.
- **Fix:** `resolveDatabaseUrl` also returns `target`, and the message prints it instead. The test asserts `target` for the unset and set cases; it was red, then green.
- **Files:** `apps/supabase/scripts/lib/databaseUrl.mjs`, `apps/supabase/scripts/lint-schema.mjs`, `apps/supabase/scripts/databaseUrl.test.ts`.
- **Commit:** `748ea37fd`.

**2. [Rule 1 - Bug] matching's example did not run even once it type-checked**
- **Found during:** Task 2.
- **Issue:** four defects beyond the two type errors:
  - `from '..'` does not resolve under tsx's ESM loader (`Cannot find module .../index.ts`).
  - `Array.from({ length }, (i: number) => ...)` named the element, not the index, so every question got the id `qundefined`.
  - The answers were numbers, but `OrdinalQuestion.fromLikert` takes its choice ids (`choice_N`), so matching threw `Value must be a string`.
  - The output paired `manhattanMatches[i]` with `directionalMatches[i]`, but each list is sorted by its own metric, so rows mixed up candidates.
- **Fix:**
  - Import from `../src`.
  - Name the index with `(_, i)`.
  - Answer with `choice_${n}`.
  - Look up the directional match by `target`.
  - The candidate label shows the answer values, where it printed `[object Object]` before.
  - The header names the command CLAUDE.md gives (`tsx examples/example.ts` from `packages/matching`).
- **Files:** `packages/matching/examples/example.ts`.
- **Commit:** `0381e5605`.

### Deferred (logged in `deferred-items.md`)

- `lint-schema.mjs` builds its `psql` command as a shell string with `DB_URL` unquoted. The value is the operator's own environment, and the line is outside this plan's edit and overlaps other branches.
- `lint-schema.mjs` has 21 pre-existing ESLint errors (`no-console`, `func-style`) that no gate lints. 254-03 did not change the count.

## Threat Flags

None. T-254-05 and T-254-06 are mitigated as planned, and T-254-05 also covers the cannot-connect message. T-254-07 is accepted, and the step's comment keeps its premise.

## Known Stubs

None.

## Self-Check: PASSED

- All of these files exist: `apps/supabase/scripts/lib/databaseUrl.mjs`, `apps/supabase/scripts/databaseUrl.test.ts`, `deferred-items.md` and this SUMMARY.
- Commits `880f93857`, `3a858b347`, `0381e5605`, `263c6a13a`, `748ea37fd` and `774c2a350` are all in `git log`.
